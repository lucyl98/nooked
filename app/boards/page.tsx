import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import BoardsHome, { type BoardSummary } from "@/components/boards/BoardsHome";

export default async function BoardsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: boards } = await supabase
    .from("boards")
    .select(
      `id, title, created_at,
       board_members ( user_id, profiles ( id, display_name, color ) ),
       board_items ( id, type, content )`
    )
    .order("created_at", { ascending: false });

  const summaries: BoardSummary[] = (boards ?? []).map((b) => {
    const items = (b.board_items ?? []) as {
      id: string;
      type: string;
      content: { url?: string; colors?: string[]; color?: string };
    }[];
    const firstImage = items.find((i) => i.type === "image" && i.content?.url);
    return {
      id: b.id,
      title: b.title,
      pinCount: items.length,
      thumbnailUrl: firstImage?.content.url ?? null,
      members: ((b.board_members ?? []) as unknown as {
        profiles: { id: string; display_name: string; color: string } | null;
      }[])
        .map((m) => m.profiles)
        .filter((p): p is { id: string; display_name: string; color: string } => !!p),
    };
  });

  return (
    <BoardsHome
      boards={summaries}
      userId={user.id}
      isGuest={!!user.is_anonymous}
    />
  );
}
