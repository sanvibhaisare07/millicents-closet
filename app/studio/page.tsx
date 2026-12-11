import { Suspense } from "react";
import Studio from "@/components/studio/Studio";

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="fashion-page"><h1>Create a Look</h1></div>}>
      <Studio />
    </Suspense>
  );
}
