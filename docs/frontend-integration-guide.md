# Frontend Integration Guide (AI Handoff Spec — Flutter MVC + Dio + MultiProvider)

Use this document as the complete backend + architecture specification for implementing the Emplyo Flutter frontend (MVC pattern with `provider` `MultiProvider`, `dio`, and `flutter_secure_storage`).

---

## 1. Base URLs & Live Specs

- **API v1 Base URL (Production):** `https://emplyo-backend-t4fb.onrender.com/api/v1`
- **API v1 Base URL (Local Dev):** `http://localhost:3000/api/v1`
- **Health Check:** `https://emplyo-backend-t4fb.onrender.com/health`
- **Interactive API Docs (Scalar UI):** `https://emplyo-backend-t4fb.onrender.com/docs`
- **Machine-Readable OpenAPI 3.1 Spec:** `https://emplyo-backend-t4fb.onrender.com/openapi.json`

> **Render Free-Tier Note:** The first request after ~15 minutes of inactivity may take 15–30 seconds while Render wakes up. Set Dio `connectTimeout` and `receiveTimeout` to **at least `35` seconds** (`Duration(seconds: 35)`).

---

## 2. Recommended Flutter MVC Folder Structure

```text
lib/
├── core/
│   ├── constants/
│   │   └── app_constants.dart        # Base URL, DEPARTMENTS, EMPLOYMENT_TYPES
│   ├── network/
│   │   ├── api_client.dart           # Dio setup + AuthInterceptor
│   │   ├── auth_interceptor.dart     # Bearer injection, single-flight refresh, SESSION_REVOKED
│   │   └── session_manager.dart      # Global auto-logout handler (navigatorKey + storage clear)
│   └── storage/
│       └── token_storage_service.dart # FlutterSecureStorage for access & refresh tokens
├── models/
│   ├── account_model.dart            # Account, CreateAccountPayload, UpdateAccountPayload
│   ├── auth_session_model.dart       # AuthSessionData (account, accessToken, refreshToken)
│   └── duty_model.dart               # DutyStatusDashboard, DutyShift, DutyBreak, DutyHistoryDay
├── services/
│   ├── auth_service.dart             # checkNumber, login, refresh, getMe, logout
│   ├── account_service.dart          # createAccount, getAccounts, getById, update, delete
│   └── duty_service.dart             # getStatus, dutyOn, dutyOff, startBreak, endBreak, logBreak, history
├── controllers/                      # ChangeNotifier classes wired via MultiProvider
│   ├── auth_controller.dart          # Auth state, login/register/logout, error messages
│   ├── account_controller.dart       # Accounts list, filters, CRUD state
│   └── duty_controller.dart          # Live timer tick, Duty ON/OFF, break & history state
├── views/
│   ├── auth/
│   │   ├── phone_login_view.dart
│   │   └── create_account_view.dart
│   ├── accounts/
│   │   ├── accounts_list_view.dart
│   │   └── account_detail_view.dart
│   └── duty/
│       ├── duty_dashboard_view.dart
│       └── duty_history_view.dart
└── main.dart                         # MultiProvider + MaterialApp(navigatorKey: ...)
```

---

## 3. Flutter Network, Storage & MultiProvider Implementation

### 3.1 `TokenStorageService` (`lib/core/storage/token_storage_service.dart`)

```dart
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class TokenStorageService {
  final _storage = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
    iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
  );

  static const _keyAccessToken = 'access_token';
  static const _keyRefreshToken = 'refresh_token';

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    await Future.wait([
      _storage.write(key: _keyAccessToken, value: accessToken),
      _storage.write(key: _keyRefreshToken, value: refreshToken),
    ]);
  }

  Future<String?> getAccessToken() => _storage.read(key: _keyAccessToken);
  Future<String?> getRefreshToken() => _storage.read(key: _keyRefreshToken);

  Future<void> clearTokens() async {
    await _storage.deleteAll();
  }
}
```

### 3.2 `ApiClient` (`lib/core/network/api_client.dart`)

```dart
import 'package:dio/dio.dart';
import '../storage/token_storage_service.dart';
import 'auth_interceptor.dart';

class ApiClient {
  late final Dio dio;
  final TokenStorageService tokenStorage;

  ApiClient({required this.tokenStorage}) {
    dio = Dio(
      BaseOptions(
        baseUrl: 'https://emplyo-backend-t4fb.onrender.com/api/v1',
        connectTimeout: const Duration(seconds: 35),
        receiveTimeout: const Duration(seconds: 35),
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    dio.interceptors.add(
      AuthInterceptor(
        dio: dio,
        tokenStorage: tokenStorage,
      ),
    );
  }
}
```

### 3.3 `AuthInterceptor` (`lib/core/network/auth_interceptor.dart`)

> **Important Backend Contract Details:**
> - Emplyo wraps responses inside `response.data['data']` (`{ "status": "ok", "data": { "account": ..., "accessToken": "...", "refreshToken": "..." } }`).
> - When a user logs in on another phone, the backend returns HTTP `401` with:
>   ```json
>   {
>     "status": "error",
>     "error": "SESSION_REVOKED",
>     "message": "Session expired: logged in on another device"
>   }
>   ```

```dart
import 'package:dio/dio.dart';
import '../storage/token_storage_service.dart';
import 'session_manager.dart';

class AuthInterceptor extends Interceptor {
  final Dio dio;
  final TokenStorageService tokenStorage;

  /// Shared in-flight refresh so concurrent 401s wait for the same refresh
  /// instead of failing immediately.
  Future<String?>? _refreshFuture;
  static const String _retriedKey = '__auth_retried';

  AuthInterceptor({required this.dio, required this.tokenStorage});

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    if (_isPublicEndpoint(options.path)) {
      handler.next(options);
      return;
    }

    final accessToken = await tokenStorage.getAccessToken();

    if (accessToken != null && accessToken.isNotEmpty) {
      options.headers['Authorization'] = 'Bearer $accessToken';
    }

    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final statusCode = err.response?.statusCode;
    if (statusCode != 401) {
      handler.next(err);
      return;
    }

    final responseData = err.response?.data;
    final errorCode = responseData is Map ? responseData['error']?.toString() : null;

    if (errorCode == 'SESSION_REVOKED' || errorCode == 'SESSION_LOGGED_OUT') {
      await SessionManager.handleSessionRevoked(
        tokenStorage,
        reason: responseData is Map ? responseData['message']?.toString() : null,
      );
      handler.next(err);
      return;
    }

    final requestOptions = err.requestOptions;

    // Never refresh/retry the same request twice (prevents infinite 401 loops).
    if (requestOptions.extra[_retriedKey] == true ||
        _isPublicEndpoint(requestOptions.path)) {
      handler.next(err);
      return;
    }

    try {
      // If another request already refreshed the token while this one was in flight,
      // retry immediately with the newer stored token.
      final usedHeader = requestOptions.headers['Authorization']?.toString();
      final storedToken = await tokenStorage.getAccessToken();
      String? newAccessToken;

      if (storedToken != null &&
          storedToken.isNotEmpty &&
          usedHeader != 'Bearer $storedToken') {
        newAccessToken = storedToken;
      } else {
        final pending = _refreshFuture ??=
            _refreshAccessToken().whenComplete(() => _refreshFuture = null);
        newAccessToken = await pending;
      }

      if (newAccessToken == null || newAccessToken.isEmpty) {
        handler.next(err);
        return;
      }

      requestOptions.headers['Authorization'] = 'Bearer $newAccessToken';
      requestOptions.extra[_retriedKey] = true;
      final retryResponse = await dio.fetch(requestOptions);
      handler.resolve(retryResponse);
    } catch (_) {
      handler.next(err);
    }
  }

  /// Performs a single token refresh against POST /auth/refresh.
  Future<String?> _refreshAccessToken() async {
    try {
      final refreshToken = await tokenStorage.getRefreshToken();
      if (refreshToken == null || refreshToken.isEmpty) {
        return null;
      }

      final refreshDio = Dio(
        BaseOptions(
          baseUrl: dio.options.baseUrl,
          connectTimeout: dio.options.connectTimeout,
          receiveTimeout: dio.options.receiveTimeout,
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        ),
      );

      final response = await refreshDio.post(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );

      final payload = response.data?['data'] as Map<String, dynamic>?;
      if (payload == null) return null;

      final newAccessToken = payload['accessToken']?.toString();
      final newRefreshToken =
          payload['refreshToken']?.toString() ?? refreshToken;

      if (newAccessToken == null || newAccessToken.isEmpty) {
        return null;
      }

      await tokenStorage.saveTokens(
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      );

      return newAccessToken;
    } on DioException catch (e) {
      final code = e.response?.data is Map
          ? e.response?.data['error']?.toString()
          : null;
      if (code == 'SESSION_REVOKED' || code == 'SESSION_LOGGED_OUT') {
        await SessionManager.handleSessionRevoked(
          tokenStorage,
          reason: e.response?.data['message']?.toString(),
        );
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  bool _isPublicEndpoint(String path) {
    return path == '/auth/check-number' ||
        path == '/auth/login' ||
        path == '/auth/refresh' ||
        path == '/create-account';
  }
}
```

### 3.4 `SessionManager` (`lib/core/network/session_manager.dart`)

```dart
import 'package:flutter/material.dart';
import '../storage/token_storage_service.dart';

class SessionManager {
  static final GlobalKey<NavigatorState> navigatorKey =
      GlobalKey<NavigatorState>();
  static VoidCallback? onSessionInvalidated;
  static bool _isHandlingRevocation = false;

  static Future<void> handleSessionRevoked(
    TokenStorageService tokenStorage, {
    String? reason,
  }) async {
    if (_isHandlingRevocation) return;
    _isHandlingRevocation = true;

    try {
      await tokenStorage.clearTokens();
      onSessionInvalidated?.call();

      final context = navigatorKey.currentContext;
      if (context != null && context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              reason ?? 'Session expired: logged in on another device',
            ),
          ),
        );
      }

      navigatorKey.currentState?.pushNamedAndRemoveUntil(
        '/login',
        (route) => false,
      );
    } finally {
      _isHandlingRevocation = false;
    }
  }
}
```

### 3.5 `MultiProvider` Setup (`lib/main.dart`)

Wire dependencies cleanly using `MultiProvider` (`provider` package) following MVC:

```dart
MultiProvider(
  providers: [
    Provider<TokenStorageService>(
      create: (_) => TokenStorageService(),
    ),
    ProxyProvider<TokenStorageService, ApiClient>(
      update: (_, tokenStorage, __) => ApiClient(tokenStorage: tokenStorage),
    ),
    ProxyProvider2<ApiClient, TokenStorageService, AuthService>(
      update: (_, apiClient, tokenStorage, __) => AuthService(
        dio: apiClient.dio,
        tokenStorage: tokenStorage,
      ),
    ),
    ProxyProvider<ApiClient, AccountService>(
      update: (_, apiClient, __) => AccountService(dio: apiClient.dio),
    ),
    ProxyProvider<ApiClient, DutyService>(
      update: (_, apiClient, __) => DutyService(dio: apiClient.dio),
    ),
    ChangeNotifierProxyProvider<AuthService, AuthController>(
      create: (ctx) => AuthController(authService: ctx.read<AuthService>()),
      update: (_, authService, previous) =>
          previous ?? AuthController(authService: authService),
    ),
    ChangeNotifierProxyProvider<AccountService, AccountController>(
      create: (ctx) =>
          AccountController(accountService: ctx.read<AccountService>()),
      update: (_, accountService, previous) =>
          previous ?? AccountController(accountService: accountService),
    ),
    ChangeNotifierProxyProvider<DutyService, DutyController>(
      create: (ctx) => DutyController(dutyService: ctx.read<DutyService>()),
      update: (_, dutyService, previous) =>
          previous ?? DutyController(dutyService: dutyService),
    ),
  ],
  child: MaterialApp(
    navigatorKey: SessionManager.navigatorKey,
    // Bind SessionManager.onSessionInvalidated to reset AuthController & AccountController state
  ),
)
```

---

## 4. Onboarding & Login Flow

Phone numbers can be typed in any common format (`9876543210`, `+91-9876543210`, `+91 98765 43210`, `09876543210`, `919876543210`). The backend normalizes them to `+919876543210`.

1. User enters phone `number` on `PhoneLoginView`.
2. `AuthController` calls `POST /auth/check-number` with `{"number": number}`.
3. If `response.data['data']['registered'] == true`:
   - Call `POST /auth/login` with `{"number": number, "deviceInfo": deviceInfo}`.
   - Save `accessToken` + `refreshToken` via `TokenStorageService.saveTokens(...)` and set `Account` in `AuthController`.
   - Navigate to Home / Accounts screen.
4. If `response.data['data']['registered'] == false`:
   - Navigate to `CreateAccountView` (prefilling `number`).
   - Submit `CreateAccountPayload` to `POST /create-account`.
   - Save `accessToken` + `refreshToken` from `response.data['data']` (`201 Created`) and navigate to Home / Accounts screen.

---

## 5. Backend Contract: Models, Enums & Endpoints

### Allowed Enum Values

- **`department`:** `"Operations"`, `"Sales & Marketing"`, `"Human Resources"`, `"Customer Support"`, `"Digital Marketing"`
- **`employmentType`:** `"Full-Time"`, `"Part-Time"`, `"Field Staff"`, `"Remote"`

### `Account` Fields

- `id` (`String`, UUID)
- `name`, `email`, `number`, `gender`, `dateOfBirth` (`YYYY-MM-DD`), `address`, `city`, `workLocation`
- Optional (`nullable`): `emergencyContact`, `employeeId`, `profileImage`
- `department`, `designation` (`role` alias also accepted on create/update), `joiningDate` (`YYYY-MM-DD`), `employmentType`
- `createdAt`, `updatedAt` (ISO-8601 strings)

### Endpoint Reference (Relative to `baseUrl = .../api/v1`)

| Access | Method | Path | Body / Query | Response (`response.data`) |
| --- | --- | --- | --- | --- |
| Public | `POST` | `/auth/check-number` | `{ "number": "..." }` | `200`: `{ "status": "ok", "data": { "number": "+91...", "registered": true\|false } }` |
| Public | `POST` | `/auth/login` | `{ "number": "...", "deviceInfo"?: "..." }` | `200`: `{ "status": "ok", "message": "...", "data": { account, accessToken, refreshToken, tokenType, expiresIn } }` |
| Public | `POST` | `/auth/refresh` | `{ "refreshToken": "..." }` | `200`: `{ "status": "ok", "message": "...", "data": { account, accessToken, refreshToken, tokenType, expiresIn } }` |
| Public | `POST` | `/create-account` | All required + optional fields | `201`: `{ "status": "ok", "message": "...", "data": { account, accessToken, refreshToken, tokenType, expiresIn } }` |
| Bearer | `GET` | `/auth/me` | — | `200`: `{ "status": "ok", "data": account }` |
| Bearer | `POST` | `/auth/logout` | — | `200`: `{ "status": "ok", "message": "Logged out successfully" }` |
| Bearer | `GET` | `/accounts` | `?department=&employmentType=&search=` | `200`: `{ "status": "ok", "count": N, "data": [account, ...] }` |
| Bearer | `GET` | `/accounts/:id` | — | `200`: `{ "status": "ok", "data": account }` |
| Bearer | `PUT`/`PATCH` | `/update-account/:id` | Partial fields | `200`: `{ "status": "ok", "message": "...", "data": account }` |
| Bearer | `DELETE` | `/delete-account/:id` | — | `200`: `{ "status": "ok", "message": "...", "data": { "id": "..." } }` |
| Bearer | `GET` | `/duty/status` | `?date=YYYY-MM-DD` (optional) | `200`: `{ "status": "ok", "data": DutyStatusDashboard }` |
| Bearer | `POST` | `/duty/on` | `{ "note"?: "..." }` | `201`: `{ "status": "ok", "message": "...", "data": { shift, dashboard } }` |
| Bearer | `POST` | `/duty/off` | `{ "note"?: "..." }` | `200`: `{ "status": "ok", "message": "...", "data": { shift, dashboard } }` |
| Bearer | `POST` | `/duty/break/start` | `{ "breakType"?: "MANUAL"\|"AUTO", "reason"?: "..." }` | `201`: `{ "status": "ok", "message": "...", "data": { breakRecord, shift, dashboard } }` |
| Bearer | `POST` | `/duty/break/end` | — | `200`: `{ "status": "ok", "message": "...", "data": { breakRecord, shift, dashboard } }` |
| Bearer | `POST` | `/duty/break/log` | `{ "startTime", "endTime", "breakType"?, "reason"?, "shiftId"? }` | `201`: `{ "status": "ok", "message": "...", "data": { breakRecord, shift, dashboard } }` |
| Bearer | `GET` | `/duty/history` | `?date=&from=&to=&limit=` | `200`: `{ "status": "ok", "data": { count, dailySummaries, shifts } }` |
| Bearer | `POST` | `/duty/app-usage/sync` | `{ dutyDate, timezone?, deviceId?, dutyRanges, apps }` | `200`: `{ "success": true, "message": "...", "data": { id, totalDutySeconds, totalForegroundMillis, totalOtherForegroundMillis, totalAppsCount, totalOpenCount, syncedAt } }` |
| Bearer | `GET` | `/duty/app-usage` | `?date=YYYY-MM-DD&includeSelf=true\|false` | `200`: `{ "success": true, "message": "...", "data": { ..., apps } }` |
| Bearer | `GET` | `/duty/app-usage/history` | `?from=&to=&limit=` | `200`: `{ "success": true, "message": "...", "data": { count, dailySummaries } }` |
| Bearer (Admin/Mgr) | `GET` | `/admin/duty/app-usage` | `?userId=&date=&from=&to=&page=&limit=` | `200`: `{ "success": true, "data": { page, limit, total, records } }` |

### Error Shape

```json
{
  "status": "error",
  "error": "SESSION_REVOKED",
  "message": "Session expired: logged in on another device",
  "details": {
    "email": "A valid email address is required"
  }
}
```

- `400`: Validation failed (show `details` per field).
- `401`: Unauthorized / `SESSION_REVOKED` / `SESSION_LOGGED_OUT` / expired token.
- `404`: Number not registered (on `/auth/login` without details) or account ID not found.
- `409`: Duplicate `email`, `number`, or `employeeId`.

---

## 6. Copy-Paste Prompt for Frontend AI

Paste this prompt along with `docs/frontend-integration-guide.md` (or GitHub URL `https://github.com/loohhostels-lab/Emplyo-backend/blob/main/docs/frontend-integration-guide.md`) into your Flutter AI:

> Implement the complete Emplyo authentication and account management integration in this Flutter project using the attached spec (`docs/frontend-integration-guide.md`).
>
> Requirements:
> 1. Follow a clean **MVC folder structure** (`lib/core/`, `lib/models/`, `lib/services/`, `lib/controllers/`, `lib/views/`) and register all services and `ChangeNotifier` controllers in **`MultiProvider`** (`provider` package) inside `main.dart`.
> 2. Use **`Dio` + `AuthInterceptor` + `TokenStorageService` (`flutter_secure_storage`) + `SessionManager`** exactly as specified in Section 3 with `baseUrl = 'https://emplyo-backend-t4fb.onrender.com/api/v1'` and `35s` timeouts.
> 3. Note that Emplyo wraps responses inside `response.data['data']` (for `accessToken`, `refreshToken`, `account`, `registered`) and returns `response.data['error'] == 'SESSION_REVOKED'` on `401` when another device logs in — handle both `SESSION_REVOKED` / `SESSION_LOGGED_OUT` auto-logout and concurrent single-flight `/auth/refresh` token rotation properly.
> 4. Implement the phone-number flow:
>    - `PhoneLoginView` -> `POST /auth/check-number` (`9876543210` or `+91-9876543210`).
>    - If `registered == true` -> `POST /auth/login` -> save tokens & account -> Home.
>    - If `registered == false` -> `CreateAccountView` (dropdowns for `department` & `employmentType`, `YYYY-MM-DD` date pickers, optional `emergencyContact`, `employeeId`, `profileImage`) -> `POST /create-account` -> save tokens & account -> Home.
> 5. Implement `AccountsListView` (with `department`, `employmentType`, and `search` filters), `AccountDetailView` / Profile (`GET /auth/me`, `GET /accounts/:id`), Edit (`PATCH /update-account/:id`), Delete (`DELETE /delete-account/:id`), and Logout (`POST /auth/logout`), displaying `details` field errors on `400` and conflict messages on `409`.
> 6. Implement **Module 2: Duty Management** (`DutyDashboardView` + `DutyHistoryView` + `DutyService` + `DutyController`):
>    - Load `GET /duty/status` on dashboard init; render Duty Status badge (`On Duty` / `On Break` / `Off Duty`), `Started at` formatted from `activeShift.startTime`, live ticking `HH:MM:SS` timer initialized from `todaySummary.totalWorkingSeconds` + `serverTime` (ticking when `dutyStatus == 'ON_DUTY'`, paused when `'ON_BREAK'` or `'OFF_DUTY'`), `Working Time` (`workingFormatted`), `Break Time` (`breakFormatted`), and `Attendance` (`attendanceStatus` + `dutyDate`).
>    - Wire primary button (`POST /duty/on`, `POST /duty/off`), break buttons (`POST /duty/break/start`, `POST /duty/break/end`, `POST /duty/break/log`), and daily history (`GET /duty/history`).
