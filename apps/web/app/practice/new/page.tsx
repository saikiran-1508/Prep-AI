import { NewPractice } from "@/components/practice/new-practice";
export const metadata = { title: "New interview" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  return <NewPractice initialMode={params.mode} />;
}
