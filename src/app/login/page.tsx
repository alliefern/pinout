import { AuthPage } from "@/components/home/AuthPage";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
