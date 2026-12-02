import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Vision board" };

export default function Page() {
  return (
    <ComingSoon
      title="Vision board"
      description="Ta boussole pour 2027 : images, vidéos, notes et objectifs, réunis sur un même tableau."
    />
  );
}
