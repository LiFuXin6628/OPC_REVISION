import { Slogan } from "@/components/public/slogan";
import Image from "next/image";
import { ArrowDownRight, ArrowUpRight, HeartHandshake, MapPin } from "lucide-react";
import { Action } from "@/components/ui/action";
import { Activities } from "@/components/public/campaign";
import { assets, project } from "@/lib/constants";
import { EventLocations } from "@/components/public/event-locations";
import { donationsOpen } from "@/lib/donations";

export default function Home() {
  return <>
    <section className="section wrap hero">
      <div className="hero-copy motion-intro">
        <p className="eyebrow"><HeartHandshake aria-hidden="true" /> Dự án thiện nguyện của sinh viên Bách khoa</p>
        <Slogan />
      </div>
      <div className="hero-copy motion-intro">
        <p className="lede">Ngày {project.eventDateLabel}, RE:VISION sẽ đến với học sinh {project.school} tại Gia Lai để kiểm tra thị lực, hướng dẫn chăm sóc mắt và hỗ trợ kính phù hợp.</p>
        <div className="cluster">
          {donationsOpen && <Action href="/contribute" variant="rose">Ủng hộ dự án <ArrowUpRight aria-hidden="true" /></Action>}
          <Action href="/about" variant="alt">Về dự án <ArrowDownRight aria-hidden="true" /></Action>
        </div>
      </div>
      {donationsOpen && <figure className="hero-image motion-intro motion-media">
        <Image src={assets.banner} alt="Minh họa trao tặng gọng kính cho RE:VISION" width={1600} height={400} sizes="(max-width: 1248px) 100vw, 1200px" priority />
        <figcaption><MapPin size={16} aria-hidden="true" /> Làng Chư Đang Ya, xã Biển Hồ, {project.location}</figcaption>
      </figure>}
    </section>
    <div className="wrap mt-8"><EventLocations /></div>
    <section className="section wrap stack">
      <h2 data-motion-reveal="heading">Hoạt động tại điểm trường</h2>
      <Activities />
    </section>
    {donationsOpen && <section className="wrap mb-12" data-motion-reveal="panel"><div className="feature stack">
      <h2>Cùng giúp các em có kính phù hợp</h2>
      <p className="lede">Bạn có thể tặng gọng kính còn tốt, đóng góp kinh phí, hỗ trợ vật tư hoặc đồng hành bằng chuyên môn.</p>
      <div><Action href="/contribute">Xem cách đóng góp <ArrowUpRight aria-hidden="true" /></Action></div>
    </div></section>}
  </>;
}
