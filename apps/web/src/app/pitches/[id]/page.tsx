import { PitchDetailPage } from "@/views/pitches/PitchDetailPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PitchDetailPage id={id} />;
}
