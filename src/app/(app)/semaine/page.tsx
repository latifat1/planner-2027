import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Ma semaine" };

export default function Page() {
  return (
    <ComingSoon
      title="Ma semaine"
      description="Tes tâches du travail et du perso, jour par jour, pour avancer pas à pas."
    />
  );
}
