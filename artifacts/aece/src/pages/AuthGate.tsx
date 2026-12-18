import { useAuth } from "@/lib/auth/AuthContext";
import { InitialOwnerSetup } from "./auth/InitialOwnerSetup";
import { LoginPage } from "./auth/LoginPage";

export function AuthGate() {
  const { setupRequired } = useAuth();
  return setupRequired ? <InitialOwnerSetup /> : <LoginPage />;
}
