import {
  DEPARTMENTS,
  EMPLOYMENT_TYPES,
  accounts,
  type Account,
  type Department,
  type EmploymentType,
  type NewAccount,
} from "../db/schemas/account.schema.ts";
import {
  userSessions,
  type NewUserSession,
  type UserSession,
} from "../db/schemas/session.schema.ts";

export {
  DEPARTMENTS,
  EMPLOYMENT_TYPES,
  accounts,
  userSessions,
  type Account,
  type Department,
  type EmploymentType,
  type NewAccount,
  type NewUserSession,
  type UserSession,
};

export interface CreateAccountInput {
  name: string;
  email: string;
  number: string;
  gender: string;
  dateOfBirth: string;
  address: string;
  city: string;
  workLocation: string;
  emergencyContact: string | null;
  employeeId: string | null;
  department: Department;
  designation: string;
  joiningDate: string;
  employmentType: EmploymentType;
  profileImage: string | null;
}

export type UpdateAccountInput = Partial<CreateAccountInput>;

export interface AccountListFilters {
  department?: Department;
  employmentType?: EmploymentType;
  search?: string;
}

export interface AuthTokenResult {
  account: Account;
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: string;
}
