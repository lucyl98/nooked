import { notFound } from "next/navigation";
import DemoBoard from "./DemoBoard";

// Dev-only offline canvas for testing touch / upload / editing on a phone
// without signing in. Never served in production.
export default function DevBoardPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DemoBoard />;
}
