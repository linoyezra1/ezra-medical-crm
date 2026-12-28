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

export async function loadAppData(): Promise<AppData> {
  // During Railway image build, private DB host is unreachable — never fail the build.
  try {
    // Migrate legacy DB status `completed` → certificates_pending (one-shot)
    await prisma.lead.updateMany({
      where: { courseStatus: "completed" },
      data: { courseStatus: "certificates_pending" },
    });

    // Backfill TrainingSession rows from sessionsJson when missing
    const needsSessionBackfill = await prisma.lead.findMany({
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
    for (const lead of needsSessionBackfill) {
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

    await ensureExternalParticipantsInDirectory();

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
          participants: true,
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
          activityLogs: { orderBy: { createdAt: "desc" }, take: 50 },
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
            include: {
              lead: {
                select: {
                  id: true,
                  fullName: true,
                  courseType: true,
                  courseTypeOther: true,
                  courseCategory: true,
                  courseCategoryOther: true,
                },
              },
            },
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

    const leads = leadsDb.filter((l) => l.activityType !== "equipment").map(mapLead);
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
      .map(mapEquipmentDeal);

    const clients = accounts.map(mapClient);
    const tasks = tasksDb.map(mapTask);
    const trainees = traineesDb.map((t) => ({
      ...mapTrainee(t),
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
