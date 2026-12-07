import { redirect } from "next/navigation";

// Single-player mode: the dashboard on "/" is the profile page.
export default function Profile() {
  redirect("/");
}
