import { vrPlatforms } from "@oasis/shared";

export function PlatformIcons({ platforms, labels = false }: { platforms?: readonly string[]; labels?: boolean }) {
  return <>{vrPlatforms.filter(name => platforms?.includes(name)).map(name =>
    <span className="vr-platform" key={name}>
      <img src={"/images/platform-" + name.toLowerCase() + ".png"} width={18} height={18}
        alt={labels ? "" : name} title={name}/>
      {labels && name}
    </span>
  )}</>;
}

export function PlatformRestriction({ platforms }: { platforms?: readonly string[] }) {
  if (!platforms?.includes("PCVR") || platforms.includes("Android")) return null;
  return <span className="vr-platform">
    <img src="/images/platform-pcvr.png" width={18} height={18} alt="PCVR only" title="PCVR only"/>
  </span>;
}
