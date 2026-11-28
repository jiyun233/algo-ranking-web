import { createContext, useContext } from 'react';

export interface AdminSessionValue {
  logout: () => Promise<void>;
}

export const AdminSessionContext = createContext<AdminSessionValue | null>(null);

export function useAdminSession(): AdminSessionValue | null {
  return useContext(AdminSessionContext);
}