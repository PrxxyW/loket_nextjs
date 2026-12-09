import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { signSession, verifySession } from "@/lib/auth";
import {
  getCurrentShift,
  getLoginEligibleShifts,
  getTodayRange,
} from "@/lib/time";

const SESSION_COOKIE = "loket_session";
const SESSION_SECONDS = 60 * 60 * 8;

type TargetRole = "ADMIN" | "LAYANAN_PUBLIK" | "PERMINTAAN_DATA" | "DEFAULT";

export async function POST(request: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let session;
  try {
    session = await verifySession(token);
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const requestedRole = body?.role as TargetRole | undefined;
  if (
    requestedRole !== "ADMIN" &&
    requestedRole !== "LAYANAN_PUBLIK" &&
    requestedRole !== "PERMINTAAN_DATA" &&
    requestedRole !== "DEFAULT"
  ) {
    return NextResponse.json({ error: "Role tidak valid." }, { status: 400 });
  }

  if (requestedRole === "ADMIN" && !session.isAdmin) {
    return NextResponse.json(
      { error: "Hanya admin yang dapat beralih ke role Administrator." },
      { status: 403 },
    );
  }

  let role: "ADMIN" | "LAYANAN_PUBLIK" | "PERMINTAAN_DATA" | null = null;
  let shift: "PAGI" | "SIANG" | null = null;
  let assignmentId: number | null = null;
  let counterId: number | null = null;
  let isSubstitute = false;
  let redirect = "/";

  if (requestedRole === "ADMIN") {
    role = "ADMIN";
    shift = null;
    assignmentId = null;
    counterId = null;
    isSubstitute = false;
    redirect = "/admin/assignments";
  } else if (requestedRole === "DEFAULT") {
    const loginEligibleShifts = await getLoginEligibleShifts();
    const { start, end } = getTodayRange();
    const assignments = await prisma.assignment.findMany({
      where: {
        userId: session.userId,
        date: { gte: start, lte: end },
      },
      orderBy: { createdAt: "desc" },
    });
    const openAttendance = await prisma.attendance.findFirst({
      where: {
        userId: session.userId,
        date: { gte: start, lte: end },
        checkInAt: { not: null },
        checkOutAt: null,
      },
      orderBy: { createdAt: "desc" },
    });
    const assignment =
      (openAttendance
        ? assignments.find(
            (item) =>
              item.shift === openAttendance.shift &&
              item.role === openAttendance.role,
          )
        : null) ??
      loginEligibleShifts
        .map((eligibleShift) =>
          assignments.find((item) => item.shift === eligibleShift),
        )
        .find(Boolean);

    if (assignment) {
      if (assignment.role === "LAYANAN_PUBLIK" && !assignment.counterId) {
        return NextResponse.json(
          { error: "Penugasan belum memiliki loket." },
          { status: 400 },
        );
      }
      role = assignment.role;
      shift = assignment.shift;
      assignmentId = assignment.id;
      counterId = assignment.counterId ?? null;
      redirect =
        role === "PERMINTAAN_DATA"
          ? "/attendance"
          : counterId
            ? `/loket/${counterId}`
            : "/";
    } else {
      role = null;
      shift = null;
      assignmentId = null;
      counterId = null;
      redirect = "/rekap-saya";
    }
    isSubstitute = false;
  } else {
    const loginEligibleShifts = await getLoginEligibleShifts();
    shift = loginEligibleShifts[0] ?? (await getCurrentShift());
    assignmentId = null;
    isSubstitute = true;
    role = requestedRole;

    if (requestedRole === "PERMINTAAN_DATA") {
      counterId = null;
      redirect = "/attendance";
    } else {
      const requestedCounterId = Number(body?.counterId);
      const counter = Number.isInteger(requestedCounterId)
        ? await prisma.counter.findUnique({
            where: { id: requestedCounterId },
            select: { id: true },
          })
        : await prisma.counter.findFirst({
            orderBy: { id: "asc" },
            select: { id: true },
          });

      if (!counter) {
        return NextResponse.json(
          { error: "Loket tidak ditemukan." },
          { status: 400 },
        );
      }

      counterId = counter.id;
      redirect = `/loket/${counter.id}`;
    }
  }

  const newToken = await signSession(
    {
      userId: session.userId,
      counterId,
      nama: session.nama,
      username: session.username,
      role,
      shift,
      assignmentId,
      isAdmin: session.isAdmin,
      isEvaluationAdmin: Boolean(session.isEvaluationAdmin),
      ...(isSubstitute ? { isSubstitute: true } : {}),
    },
    SESSION_SECONDS,
  );

  const response = NextResponse.json({
    ok: true,
    role,
    counterId,
    isSubstitute,
    redirect,
  });

  response.cookies.set({
    name: SESSION_COOKIE,
    value: newToken,
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_SECONDS,
    path: "/",
  });

  return response;
}
