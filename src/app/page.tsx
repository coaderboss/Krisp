import prisma from "@/lib/prisma";
import HomeClientSPA from "@/components/home/HomeClientSPA";

export const instant = false;

export default async function HomePage() {
  // Safe fetch real-time live data from database
  let registeredCount = 0;
  let activeSlot: any = null;
  let pastSlots: any[] = [];
  let activeForms: any[] = [];
  let totalEventResponses = 0;
  let globalMedia: any = null; 

  try {
    const results = await Promise.all([
      prisma.application.count(),
      prisma.clubSettings.findUnique({ where: { id: "global" } }),
      prisma.weeklySlot.findFirst({
        where: { isPublished: true },
        include: { selectedTrainees: { include: { user: true } } },
        orderBy: { weekStartDate: "desc" },
      }),
      prisma.weeklySlot.findMany({
        where: { isPublished: true },
        include: { selectedTrainees: { include: { user: true } } },
        orderBy: { weekEndDate: "desc" },
        take: 4,
      }),
      prisma.form.findMany({
        where: { isActive: true },
        include: { questions: { select: { id: true } } },
        orderBy: [{ isMaster: "desc" }, { createdAt: "desc" }],
        take: 4
      }),
      prisma.formResponse.count()
    ]);

    registeredCount = results[0];
    globalMedia = results[1]; 
    activeSlot = results[2];
    pastSlots = results[3];
    activeForms = results[4];
    totalEventResponses = results[5];
  } catch (err) {
    console.warn("HomePage: Database fetch deferred or offline during build.");
  }

  const totalCommunityReach = registeredCount + totalEventResponses;

  // Safely parse dynamic media array and extract the first URL (Fallback to default)
  let officialReelUrl = "https://www.instagram.com/p/DekdEaWzhSa/embed/";
  try {
    if (globalMedia?.mediaUrls) {
      const parsedUrls = JSON.parse(globalMedia.mediaUrls);
      if (Array.isArray(parsedUrls) && parsedUrls.length > 0) {
        const firstItem = parsedUrls[0];
        const rawUrl = typeof firstItem === "object" && firstItem.url ? firstItem.url : firstItem;
        
        if (rawUrl && typeof rawUrl === "string") {
          if (rawUrl.includes("instagram.com") && !rawUrl.includes("/embed")) {
            officialReelUrl = rawUrl.split("?")[0].replace(/\/$/, "") + "/embed/";
          } else {
            officialReelUrl = rawUrl;
          }
        }
      }
    }
  } catch (e) {
    console.error("Failed to parse global media URLs:", e);
  }

  return (
    <HomeClientSPA 
      registeredCount={registeredCount}
      activeSlot={activeSlot}
      pastSlots={pastSlots}
      activeForms={activeForms}
      totalCommunityReach={totalCommunityReach}
      officialReelUrl={officialReelUrl}
    />
  );
}