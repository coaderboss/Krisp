import prisma from "@/lib/prisma";
import HomeClientSPA from "@/components/home/HomeClientSPA";

export const instant = false;

export default async function HomePage() {
  let registeredCount = 0;
  let activeSlot: any = null;
  let activeForms: any[] = [];
  let totalCommunityReach = 0;
  let globalMedia: { mediaUrls: string } | null = null;

  try {
    const [masterCount, settings, publishedSlot, forms, totalResponses] = await Promise.all([
      prisma.formResponse.count({ where: { form: { isMaster: true } } }),
      prisma.clubSettings.findUnique({ where: { id: "global" }, select: { mediaUrls: true } }),
      prisma.weeklySlot.findFirst({
        where: { isPublished: true },
        select: {
          id: true,
          weekStartDate: true,
          weekEndDate: true,
          title: true,
          theme: true,
          maxPresenters: true,
          selectedTrainees: {
            select: {
              id: true,
              topicSummary: true,
              status: true,
              user: {
                select: {
                  name: true,
                  department: true,
                },
              },
            },
          },
        },
        orderBy: { weekStartDate: "desc" },
      }),
      prisma.form.findMany({
        where: { isActive: true },
        select: {
          id: true,
          title: true,
          isMaster: true,
          _count: { select: { questions: true } },
        },
        orderBy: [{ isMaster: "desc" }, { createdAt: "desc" }],
        take: 4,
      }),
      prisma.formResponse.count(),
    ]);

    registeredCount = masterCount;
    globalMedia = settings;
    activeSlot = publishedSlot
      ? {
          ...publishedSlot,
          selectedTrainees: publishedSlot.selectedTrainees.map((t) => ({
            ...t,
            topicInterested: t.topicSummary || "Bulletin Core",
          })),
        }
      : null;
    activeForms = forms.map((f) => ({
      ...f,
      questions: Array.from({ length: f._count.questions }),
    }));
    totalCommunityReach = totalResponses;
  } catch {
    console.warn("HomePage: Database fetch deferred or offline during build.");
  }

  // Safely parse dynamic media array and enforce https URL allowlist
  let officialReelUrl = "https://www.instagram.com/p/DekdEaWzhSa/embed/";
  try {
    if (globalMedia?.mediaUrls) {
      const parsedUrls = JSON.parse(globalMedia.mediaUrls);
      if (Array.isArray(parsedUrls) && parsedUrls.length > 0) {
        const firstItem = parsedUrls[0];
        const rawUrl = typeof firstItem === "object" && firstItem?.url ? firstItem.url : firstItem;

        if (rawUrl && typeof rawUrl === "string") {
          const urlObj = new URL(rawUrl.trim());
          if (urlObj.protocol === "https:") {
            if (urlObj.hostname.endsWith("instagram.com") && !urlObj.pathname.includes("/embed")) {
              officialReelUrl = `${urlObj.origin}${urlObj.pathname.replace(/\/$/, "")}/embed/`;
            } else if (urlObj.hostname.endsWith("instagram.com") || urlObj.hostname.endsWith("youtube.com") || urlObj.hostname === "youtu.be") {
              officialReelUrl = urlObj.toString();
            }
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
      pastSlots={[]}
      activeForms={activeForms}
      totalCommunityReach={totalCommunityReach}
      officialReelUrl={officialReelUrl}
    />
  );
}
