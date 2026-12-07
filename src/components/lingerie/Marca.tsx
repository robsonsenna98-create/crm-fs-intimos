export function Marca({ compacta = false }: { compacta?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-primary-foreground shadow-brand font-display font-extrabold">
        L
      </div>
      {!compacta && (
        <div className="leading-tight">
          <p className="font-display text-base font-bold">CRM <span className="text-brand-gradient">Lingerie</span></p>
          <p className="text-[11px] text-muted-foreground">Fábrica & Loja</p>
        </div>
      )}
    </div>
  );
}
