import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Full-screen admin tools (theme editor, email editor) outside the admin shell. */
export default function AdminEditorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
