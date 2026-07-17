import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import BoardCanvas from "@/components/board/BoardCanvas";
import type { Board, BoardItem, Comment, Profile, Reaction } from "@/lib/types";

export default async function BoardPage({
  params,
}: {
  params: Promise<{ boardId: string }>;
}) {
  const { boardId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: board } = await supabase
    .from("boards")
    .select("*")
    .eq("id", boardId)
    .single();
  if (!board) notFound(); // not a member (RLS) or doesn't exist

  const [{ data: items }, { data: members }, { data: me }] = await Promise.all([
    supabase.from("board_items").select("*").eq("board_id", boardId),
    supabase
      .from("board_members")
      .select("profiles ( id, display_name, color )")
      .eq("board_id", boardId),
    supabase.from("profiles").select("*").eq("id", user.id).single(),
  ]);

  const itemIds = (items ?? []).map((i) => i.id);
  const [{ data: reactions }, { data: comments }] = await Promise.all([
    itemIds.length
      ? supabase.from("reactions").select("*").in("item_id", itemIds)
      : Promise.resolve({ data: [] as Reaction[] }),
    itemIds.length
      ? supabase
          .from("comments")
          .select("*")
          .in("item_id", itemIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as Comment[] }),
  ]);

  const profiles = (members ?? [])
    .map((m) => m.profiles as unknown as Profile | null)
    .filter((p): p is Profile => !!p);

  const myProfile: Profile = me ?? {
    id: user.id,
    display_name: user.email?.split("@")[0] ?? "friend",
    color: "#8FAE8B",
  };

  return (
    <BoardCanvas
      board={board as Board}
      initialItems={(items ?? []) as BoardItem[]}
      initialReactions={(reactions ?? []) as Reaction[]}
      initialComments={(comments ?? []) as Comment[]}
      memberProfiles={profiles}
      me={myProfile}
    />
  );
}
