import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

export function requestStarted(): Promise<void> {
  try {
    return connection();
  } catch (error) {
    if (error instanceof Error && error.message.includes("outside a request scope")) return Promise.resolve();
    throw error;
  }
}

async function AtRequest({ render }: { render: () => ReactNode }) {
  await requestStarted();
  return render();
}

export function RequestTime({ render, fallback = null }: { render: () => ReactNode; fallback?: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <AtRequest render={render} />
    </Suspense>
  );
}
