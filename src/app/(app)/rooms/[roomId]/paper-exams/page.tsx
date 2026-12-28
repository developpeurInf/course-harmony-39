"use client";

import { RequireFeature } from "@/components/access/RequireFeature";
import RoomPaperExams from "@/views/RoomPaperExams";
import { RequirePermission } from "@/components/access/AccessUi";

export default function Page() {
  return <RequireFeature feature="gradebook"><RequirePermission perm="gradebook.manage"><RoomPaperExams /></RequirePermission></RequireFeature>;
}
