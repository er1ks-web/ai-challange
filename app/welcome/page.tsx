import { redirect } from "next/navigation";

// Single-player mode: there's no "Who are you?" step any more.
export default function Welcome() {
  redirect("/");
}
