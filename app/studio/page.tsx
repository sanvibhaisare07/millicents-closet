import { Suspense } from "react";
import Studio from "@/components/studio/Studio";
import "./studio.css";

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="fashion-page" role="status">Loading Studio…</div>}>
      <Studio />
    </Suspense>
  );
}
