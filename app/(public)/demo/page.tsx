import type { Metadata } from "next";
import { Demo } from "@/components/public/demo";
export const metadata: Metadata = { title: "Sample paper" };
export default function Page() { return <Demo />; }
