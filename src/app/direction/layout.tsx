"use client";

import DirectionLayout from "@/views/direction/DirectionLayout";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DirectionLayout>{children}</DirectionLayout>;
}
