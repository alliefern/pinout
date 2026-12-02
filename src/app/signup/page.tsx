import { AuthPage } from "@/components/home/AuthPage";

export const metadata = { title: "Register" };

export default function SignupPage() {
  return <AuthPage mode="signup" />;
}
