import Link from "next/link";
import { BrandMark } from "@/components/logo";

export default function NotFound() {
  return (
    <main className="not-found">
      <BrandMark size={44} />
      <span className="not-found-kicker">404 · NOT FOUND</span>
      <h1>这个页面还没被做出来。</h1>
      <p>链接可能已失效，或者应用已经被删除。回到工作台，重新开始一个想法。</p>
      <Link href="/" className="button-primary">
        回到 Forma 工作台
      </Link>
    </main>
  );
}
