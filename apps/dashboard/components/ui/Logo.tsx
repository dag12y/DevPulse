export default function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span aria-hidden="true" className="flex size-8 items-end justify-center gap-0.5 rounded-[0.55rem] bg-signal pb-1.5 text-[#23351d]">
        <span className="h-2 w-[3px] rounded-sm bg-current" />
        <span className="h-3.5 w-[3px] rounded-sm bg-current" />
        <span className="h-2.5 w-[3px] rounded-sm bg-current" />
        <span className="h-[1.125rem] w-[3px] rounded-sm bg-current" />
      </span>
      <span className="text-[1.2rem] font-extrabold leading-none tracking-[-0.06em]">DevPulse</span>
    </span>
  );
}
