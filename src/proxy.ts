import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { hasClerkKeys } from "@/lib/env";

const clerk = clerkMiddleware();

export default function proxy(
  ...args: Parameters<typeof clerk>
) {
  const [request] = args;

  if (!hasClerkKeys) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname === "/api/webhooks/clerk") {
    return NextResponse.next();
  }

  return clerk(...args);
}

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
