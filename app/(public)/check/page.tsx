import type { Metadata } from "next";
import { Check } from "@/components/public/check/check";
export const metadata: Metadata = { title: "Check a paper with AI" };
export default function Page() { return <Check />; }
