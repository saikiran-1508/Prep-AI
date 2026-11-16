import { InterviewWorkspace } from "@/components/practice/interview-workspace";
export const metadata = { title: "Practice interview" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InterviewWorkspace sessionId={id} />;
}
