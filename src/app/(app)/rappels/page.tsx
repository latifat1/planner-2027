import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Rappels" };

export default function Page() {
  return (
    <ComingSoon
      title="Rappels"
      description="Des rappels personnalisés, et des rappels insistants pour ce qui compte vraiment."
    />
  );
}
