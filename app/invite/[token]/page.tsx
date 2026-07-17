import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);

  const { data: boardId, error } = await supabase.rpc("join_board_via_token", {
    token,
  });

  if (error || !boardId) {
    return (
      <main className="corkboard flex min-h-screen items-center justify-center p-6">
        <div className="frame max-w-sm rotate-[-1deg] p-8 text-center">
          <div className="text-4xl">🥲</div>
          <h1 className="mt-2 font-display text-2xl font-bold">
            Invite not found
          </h1>
          <p className="mt-1 mb-5 text-sm text-ink/70">
            This invite link doesn&apos;t match any board. Ask your friend to
            send a fresh one!
          </p>
          <Link href="/boards" className="btn-pill inline-block bg-sky px-6 py-3 text-white">
            Back to my boards
          </Link>
        </div>
      </main>
    );
  }

  redirect(`/b/${boardId}`);
}
