import { prisma } from "@/lib/db";
import { ensureExternalParticipantsInDirectory } from "@/lib/actions";
import { DEFAULT_SETTINGS } from "@/lib/demo-data";
import {
  mapClient,
  mapEquipmentDeal,
  mapInstructor,
  mapInventoryItem,
  mapLead,
  mapSettings,
  mapTask,
  mapTrainee,
} from "@/lib/mappers";
import { phoneKey } from "@/lib/participant-identity";
import { isWixSource } from "@/lib/participant-source";
import { parseSessionsJson } from "@/lib/payment";
import { isFilledOnSite, loadSitePhoneKeys } from "@/lib/site-registrations";
import type {
  BusinessSettings,
  Client,
  EquipmentDeal,
  InstructorProfile,
  InventoryItem,
  Lead,
  Task,
  Trainee,
} from "@/lib/types";

export type AppData = {
  leads: Lead[];
  equipment: EquipmentDeal[];
  clients: Client[];
  trainees: Trainee[];
  inventory: InventoryItem[];
  instructors: InstructorProfile[];
  tasks: Task[];
  settings: BusinessSettings;
};

const leadParticipantSelect = {
  id: true,
  traineeId: true,
  fullName: true,
  idNumber: true,
  organizerName: true,
  courseDate: true,
  email: true,
  phone: true,
  satisfaction: true,
  feedback: true,
  kitInterest: true,
  shippingCity: true,
  shippingStreet: true,
  shippingHouseNo: true,
  shippingZip: true,
  attended: true,
  hasLmsAccess: true,
  certificateUrl: true,
  isExternal: true,
  isLead: true,
  courseType: true,
  courseCategory: true,
  leadSource: true,
  agreedPrice: true,
  paidAmount: true,
  paymentStatus: true,
  paymentDate: true,
  paymentMethod: true,
  paymentReceivedBy: true,
  paymentReceiptIssued: true,
  source: true,
  addedBy: true,
  notes: true,
  certifyingBody: true,
  examScore: true,
  examPassed: true,
  examCompletedAt: true,
  examDraftAnswers: true,
  digitalCertStatus: true,
  physicalCertStatus: true,
} as const;

const traineeParticipantSelect = {
  id: true,
  leadId: true,
  fullName: true,
  organizerName: true,
  courseDate: true,
  certificateUrl: true,
  isExternal: true,
  courseType: true,
  courseCategory: true,
  leadSource: true,
  source: true,
  addedBy: true,
  digitalCertStatus: true,
  physicalCertStatus: true,
  lead: {
    select: {
      id: true,
      fullName: true,
      courseType: true,
      courseTypeOther: true,
      courseCategory: true,
      courseCategoryOther: true,
      acquisitionSource: true,
    },
  },
} as const;

export function emptyAppData(): AppData {
  return {
    leads: [],
    equipment: [],
    clients: [],
    trainees: [],
    inventory: [],
    instructors: [],
    tasks: [],
    settings: DEFAULT_SETTINGS,
  };
}

async function runPendingDataMigrations() {
  const [legacyCompleted, needsSessionBackfill, orphanExternals] =
    await Promise.all([
      prisma.lead.count({ where: { courseStatus: "completed" } }),
      prisma.lead.count({
        where: {
          sessionsJson: { not: null },
          trainingSessions: { none: {} },
        },
      }),
      prisma.participant.count({
        where: { isExternal: true, traineeId: null },
      }),
    ]);

  if (legacyCompleted > 0) {
    await prisma.lead.updateMany({
      where: { courseStatus: "completed" },
      data: { courseStatus: "certificates_pending" },
    });
  }

  if (needsSessionBackfill > 0) {
    const leads = await prisma.lead.findMany({
      where: {
        sessionsJson: { not: null },
        trainingSessions: { none: {} },
      },
      select: {
        id: true,
        sessionsJson: true,
        shippingCity: true,
        shippingStreet: true,
        shippingHouseNo: true,
        city: true,
      },
      take: 200,
    });
    for (const lead of leads) {
      const slots = parseSessionsJson(lead.sessionsJson);
      if (!slots.length) continue;
      await prisma.trainingSession.createMany({
        data: slots.map((s, i) => ({
          leadId: lead.id,
          sortOrder: i,
          date: s.date,
          startTime: s.time,
          endTime: s.endTime || null,
          isZoom: Boolean(s.isZoom),
          zoomLink: s.isZoom && s.zoomLink?.trim() ? s.zoomLink.trim() : null,
          city: s.city || lead.shippingCity || lead.city || null,
          street: s.street || lead.shippingStreet || null,
          houseNumber: s.houseNumber || lead.shippingHouseNo || null,
        })),
      });
    }
  }

  if (orphanExternals > 0) {
    await ensureExternalParticipantsInDirectory();
  }
}

export async function loadAppData(): Promise<AppData> {
  // During Railway image build, private DB host is unreachable — never fail the build.
  try {
    await runPendingDataMigrations();

    const [
      leadsDb,
      accounts,
      tasksDb,
      settings,
      assets,
      traineesDb,
      inventoryDb,
      instructorsDb,
      sitePhones,
    ] = await Promise.all([
      prisma.lead.findMany({
        include: {
          participants: { select: leadParticipantSelect },
          trainingSessions: { orderBy: { sortOrder: "asc" } },
          expenses: true,
          tripEscortStaff: { orderBy: { createdAt: "asc" } },
          trainingSales: {
            include: {
              inventoryItem: true,
              participant: { select: { id: true, fullName: true } },
              reportedByInstructor: { select: { id: true, name: true } },
            },
          },
          instructorRef: true,
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.account.findMany({
        include: { contacts: true },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.followUpTask.findMany({
        orderBy: { dueDate: "asc" },
      }),
      prisma.settings.findUnique({ where: { id: "default" } }),
      prisma.courseAsset.findMany(),
      prisma.trainee.findMany({
        include: {
          participants: {
            where: { attended: true },
            orderBy: { createdAt: "asc" },
            select: traineeParticipantSelect,
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.inventoryItem.findMany({
        include: {
          components: { include: { child: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.instructor.findMany({ orderBy: { name: "asc" } }),
      loadSitePhoneKeys(),
    ]);

    const leads = leadsDb
      .filter((l) => l.activityType !== "equipment")
      .map((l) => mapLead(l as unknown as Parameters<typeof mapLead>[0]));
    /** מודרכים שמילאו את טופס Wix באחת ההדרכות, גם אם עוד לא סומנה נוכחות */
    const wixTraineeIds = new Set<string>();
    for (const lead of leads) {
      for (const p of lead.participants) {
        p.filledOnSite = isFilledOnSite(p, sitePhones);
        if (p.traineeId && isWixSource(p.source)) wixTraineeIds.add(p.traineeId);
      }
    }

    const equipment = leadsDb
      .filter((l) => l.activityType === "equipment" || l.activityType === "combined")
      .map((l) =>
        mapEquipmentDeal(l as unknown as Parameters<typeof mapEquipmentDeal>[0]),
      );

    const clients = accounts.map(mapClient);
    const tasks = tasksDb.map(mapTask);
    const trainees = traineesDb.map((t) => ({
      ...mapTrainee(t as unknown as Parameters<typeof mapTrainee>[0]),
      filledOnSite: wixTraineeIds.has(t.id) || sitePhones.has(phoneKey(t.phone)),
    }));
    const inventory = inventoryDb.map(mapInventoryItem);
    const instructors = instructorsDb.map(mapInstructor);
    const businessSettings = mapSettings(settings, assets);

    return {
      leads,
      equipment,
      clients,
      trainees,
      inventory,
      instructors,
      tasks,
      settings: businessSettings,
    };
  } catch (error) {
    console.warn("[loadAppData] DB unavailable — using empty state", error);
    return emptyAppData();
  }
}
