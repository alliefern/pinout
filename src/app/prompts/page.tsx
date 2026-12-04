import { PromptLibraryPage } from "@/components/prompts/PromptLibraryPage";

export const metadata = {
  title: "Prompt library",
  description: "Prompts the Gone Shipping crew actually uses, sorted by what they're for. Every one is safety-checked before it lands here.",
};

export default function Prompts() {
  return <PromptLibraryPage />;
}
