import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Calendrier" };

export default function Page() {
  return (
    <ComingSoon
      title="Calendrier"
      description="Les 12 mois de 2027 en un coup d'œil, pour placer tes temps forts et tes échéances."
    />
  );
}
