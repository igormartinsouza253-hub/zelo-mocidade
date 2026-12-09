import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Filter, X, Search } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { useIsMobile } from "@/hooks/use-mobile";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { useActiveGroup } from "@/hooks/useActiveGroup";
import { MobileActionBar } from "@/components/mobile/MobileActionBar";
import { MeetingDateInput } from "@/components/reunioes/MeetingDateInput";
import { PrayerMemberPicker } from "@/components/reunioes/PrayerMemberPicker";
import { dateToString } from "@/lib/date-utils";
import { useAuth } from "@/hooks/useAuth";
import { OfflineFormStatus } from "@/components/OfflineFormStatus";
import { deleteOfflineDraft, enqueueOfflineMutation, readOfflineDraft, saveOfflineDraft } from "@/offline/offlineDb";
import { useOfflineMode } from "@/hooks/useOfflineMode";

// Lista de livros da Bíblia com seus capítulos
const bibliaLivros: Record<string, number> = {
  "Gênesis": 50, "Êxodo": 40, "Levítico": 27, "Números": 36, "Deuteronômio": 34,
  "Josué": 24, "Juízes": 21, "Rute": 4, "1 Samuel": 31, "2 Samuel": 24,
  "1 Reis": 22, "2 Reis": 25, "1 Crônicas": 29, "2 Crônicas": 36, "Esdras": 10,
  "Neemias": 13, "Ester": 10, "Jó": 42, "Salmos": 150, "Provérbios": 31,
  "Eclesiastes": 12, "Cantares": 8, "Isaías": 66, "Jeremias": 52, "Lamentações": 5,
  "Ezequiel": 48, "Daniel": 12, "Oséias": 14, "Joel": 3, "Amós": 9,
  "Obadias": 1, "Jonas": 4, "Miquéias": 7, "Naum": 3, "Habacuque": 3,
  "Sofonias": 3, "Ageu": 2, "Zacarias": 14, "Malaquias": 4,
  "Mateus": 28, "Marcos": 16, "Lucas": 24, "João": 21, "Atos": 28,
  "Romanos": 16, "1 Coríntios": 16, "2 Coríntios": 13, "Gálatas": 6, "Efésios": 6,
  "Filipenses": 4, "Colossenses": 4, "1 Tessalonicenses": 5, "2 Tessalonicenses": 3,
  "1 Timóteo": 6, "2 Timóteo": 4, "Tito": 3, "Filemom": 1, "Hebreus": 13,
  "Tiago": 5, "1 Pedro": 5, "2 Pedro": 3, "1 João": 5, "2 João": 1,
  "3 João": 1, "Judas": 1, "Apocalipse": 22
};

const validarReferenciabiblica = (referencia: string) => {
  // Formato esperado: "Livro Capítulo:Versículo" (ex: "Salmos 23:1")
  const regex = /^(.+?)\s+(\d+):(\d+)$/;
  const match = referencia.match(regex);
  
  if (!match) return false;
  
  const [, livro, capitulo, versiculo] = match;
  const capituloNum = parseInt(capitulo);
  const versiculoNum = parseInt(versiculo);
  
  // Verifica se o livro existe
  if (!bibliaLivros[livro]) return false;
  
  // Verifica se o capítulo é válido
  if (capituloNum < 1 || capituloNum > bibliaLivros[livro]) return false;
  
  // Versículo deve ser pelo menos 1
  if (versiculoNum < 1) return false;
  
  return true;
};

const reuniaoSchema = z.object({
  data: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
    .refine((date) => {
      const meetingDate = new Date(date);
      const minDate = new Date("2000-01-01");
      const maxDate = new Date();
      maxDate.setFullYear(maxDate.getFullYear() + 1);
      return meetingDate >= minDate && meetingDate <= maxDate;
    }, "Data deve estar entre 2000 e um ano no futuro"),
  tema: z
    .string()
    .trim()
    .max(200, "Tema deve ter no máximo 200 caracteres")
    .optional(),
  observacoes: z
    .string()
    .trim()
    .max(1000, "Observações devem ter no máximo 1000 caracteres")
    .optional(),
  quem_atendeu: z
    .string()
    .trim()
    .max(200, "Quem Atendeu deve ter no máximo 200 caracteres")
    .optional(),
  palavra_referencia: z
    .string()
    .trim()
    .refine(
      (val) => !val || validarReferenciabiblica(val),
      "Referência bíblica inválida. Use o formato: Livro Capítulo:Versículo (ex: Salmos 23:1)"
    )
    .optional(),
});

interface Membro {
  id: string;
  nome: string;
  cargos: string[];
  faixa_etaria: string;
  foto_url: string | null;
  ativo: boolean;
}

interface Cargo {
  id: string;
  nome: string;
}

const NovaReuniao = () => {
  const inputClass = "h-12 rounded-2xl border-border/60 bg-background/70 text-base";
  const textareaClass = "rounded-2xl border-border/60 bg-background/70 text-base";
  const cardClass = "h-full rounded-3xl border-border/50 bg-card/95 shadow-[var(--shadow-soft)]";
  const { activeGroupId } = useActiveGroup();
  const { user } = useAuth();
  const { status } = useOfflineMode();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [membrosLoading, setMembrosLoading] = useState(true);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [selectedMembros, setSelectedMembros] = useState<string[]>([]);
  const [membrosQueOraram, setMembrosQueOraram] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [cargosDisponiveis, setCargosDisponiveis] = useState<Cargo[]>([]);
  const [selectedCargos, setSelectedCargos] = useState<string[]>([]);
  const [selectedFaixas, setSelectedFaixas] = useState<string[]>([]);
  const [formData, setFormData] = useState({
    data: dateToString(new Date()),
    tema: "",
    observacoes: "",
    numero_visitas: 0,
    recitativos_individuais: 0,
    quem_atendeu: "",
    palavra_referencia: "",
  });
  const [draftSaved, setDraftSaved] = useState(false);
  const [queued, setQueued] = useState(false);
  const [draftReady, setDraftReady] = useState(false);

  useEffect(() => {
    if (!user?.id || !activeGroupId) return;
    let cancelled = false;
    void readOfflineDraft(user.id, activeGroupId, "meeting").then((draft) => {
      if (cancelled) return;
      if (!draft) { setDraftReady(true); return; }
      const value = draft.value as { formData?: typeof formData; selectedMembros?: string[]; membrosQueOraram?: string[] };
      if (value.formData) setFormData(value.formData);
      if (value.selectedMembros) setSelectedMembros(value.selectedMembros);
      if (value.membrosQueOraram) setMembrosQueOraram(value.membrosQueOraram);
      setDraftSaved(true);
      setDraftReady(true);
    }).catch((error) => console.warn("Não foi possível restaurar a reunião salva:", error));
    return () => { cancelled = true; };
  }, [activeGroupId, user?.id]);

  useEffect(() => {
    if (!user?.id || !activeGroupId || !draftReady) return;
    const timeout = window.setTimeout(() => {
      void saveOfflineDraft(user.id, activeGroupId, "meeting", { formData, selectedMembros, membrosQueOraram })
        .then(() => setDraftSaved(true))
        .catch((error) => console.warn("Não foi possível salvar o rascunho da reunião:", error));
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [activeGroupId, draftReady, formData, membrosQueOraram, selectedMembros, user?.id]);

  const faixasEtarias = ["Crianças", "Meninos", "Meninas", "Moços", "Moças"];
  const { setConfig } = usePageHeader();

  useEffect(() => {
    const suggestedDate = searchParams.get("data");
    if (!suggestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(suggestedDate)) return;
    setFormData((prev) => ({ ...prev, data: suggestedDate }));
  }, [searchParams]);

  useEffect(() => {
    setConfig({
      title: "Nova reunião",
      showBackButton: true,
      backTo: "/reunioes",
      secondaryActions: isMobile ? null : (
        <Button type="button" variant="outline" onClick={() => navigate("/reunioes")} disabled={loading}>
          Cancelar
        </Button>
      ),
      primaryActions: isMobile ? null : (
        <Button type="button" onClick={() => formRef.current?.requestSubmit()} disabled={loading}>
          {loading ? "Salvando..." : "Salvar"}
        </Button>
      ),
    });

    return () => setConfig(null);
  }, [setConfig, isMobile, loading, navigate]);

  const loadCargos = useCallback(async () => {
    if (!activeGroupId) {
      setCargosDisponiveis([]);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("cargos")
        .select("*")
        .eq("group_id", activeGroupId)
        .order("nome");
      if (error) throw error;
      setCargosDisponiveis(data || []);
    } catch (error) {
      console.error("Erro ao carregar cargos:", error);
    }
  }, [activeGroupId]);

  const loadMembros = useCallback(async () => {
    if (!activeGroupId) {
      setMembros([]);
      setMembrosLoading(false);
      return;
    }

    setMembrosLoading(true);
    try {
      const { data, error } = await supabase
        .from("membros")
        .select("id, nome, cargos, faixa_etaria, foto_url, ativo")
        .eq("group_id", activeGroupId)
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      setMembros(data || []);
    } catch (error) {
      console.error("Erro ao carregar membros:", error);
    } finally {
      setMembrosLoading(false);
    }
  }, [activeGroupId]);

  useEffect(() => {
    void loadCargos();
    void loadMembros();
  }, [loadCargos, loadMembros]);

  const toggleCargo = (cargoNome: string) => {
    setSelectedCargos((prev) =>
      prev.includes(cargoNome)
        ? prev.filter((c) => c !== cargoNome)
        : [...prev, cargoNome]
    );
  };

  const toggleFaixa = (faixa: string) => {
    setSelectedFaixas((prev) =>
      prev.includes(faixa)
        ? prev.filter((f) => f !== faixa)
        : [...prev, faixa]
    );
  };

  const removeCargo = (cargoNome: string) => {
    setSelectedCargos((prev) => prev.filter((c) => c !== cargoNome));
  };

  const removeFaixa = (faixa: string) => {
    setSelectedFaixas((prev) => prev.filter((f) => f !== faixa));
  };

  const clearFilters = () => {
    setSelectedCargos([]);
    setSelectedFaixas([]);
  };

  const filteredMembros = membros.filter((membro) => {
    const matchesSearch = membro.nome.toLowerCase().includes(search.toLowerCase());
    const cargosDoMembro = Array.isArray(membro.cargos) ? membro.cargos : [];
    const matchesCargo =
      selectedCargos.length === 0 ||
      selectedCargos.some((cargo) => cargosDoMembro.includes(cargo));
    const matchesFaixa =
      selectedFaixas.length === 0 || selectedFaixas.includes(membro.faixa_etaria);
    return matchesSearch && matchesCargo && matchesFaixa;
  });

  const toggleMembro = (membroId: string) => {
    setSelectedMembros((prev) => {
      const isSelected = prev.includes(membroId);
      const next = isSelected ? prev.filter((id) => id !== membroId) : [...prev, membroId];
      if (isSelected) {
        setMembrosQueOraram((p) => p.filter((id) => id !== membroId));
      }
      return next;
    });
  };

  const toggleMembroQueOrou = (membroId: string) => {
    if (!selectedMembros.includes(membroId)) {
      toast.error("Para marcar oração, o membro precisa estar presente.");
      return;
    }
    setMembrosQueOraram((prev) =>
      prev.includes(membroId) ? prev.filter((id) => id !== membroId) : [...prev, membroId],
    );
  };

  const membrosQueOraramSet = useMemo(
    () => new Set(membrosQueOraram),
    [membrosQueOraram]
  );

  const presenceCounts = useMemo(() => {
    const presentes = selectedMembros.length + (formData.numero_visitas || 0);
    const total = presentes + (formData.recitativos_individuais || 0);
    return { presentes, total };
  }, [selectedMembros, formData.numero_visitas, formData.recitativos_individuais]);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validation = reuniaoSchema.safeParse({
      data: formData.data,
      tema: formData.tema || undefined,
      observacoes: formData.observacoes || undefined,
      quem_atendeu: formData.quem_atendeu || undefined,
      palavra_referencia: formData.palavra_referencia || undefined,
    });

    if (!validation.success) {
      const firstError = validation.error.errors[0];
      toast.error(firstError.message);
      return;
    }

    if (!formData.data) {
      toast.error("Por favor, selecione uma data");
      return;
    }

    if (!activeGroupId) {
      toast.error("Selecione um grupo antes de registrar uma reunião.");
      return;
    }

    if (
      selectedMembros.length === 0 &&
      (!formData.numero_visitas || formData.numero_visitas === 0)
    ) {
      toast.error("Registre pelo menos um membro presente ou uma visita.");
      return;
    }

    const meetingId = crypto.randomUUID();
    const buildOfflineRows = (userId: string) => {
      const memberById = new Map(membros.map((member) => [member.id, member] as const));
      return {
        meeting: {
          id: meetingId,
          group_id: activeGroupId,
          created_by_user_id: userId,
          data: formData.data,
          tema: formData.tema,
          observacoes: formData.observacoes,
          numero_visitas: formData.numero_visitas,
          recitativos_individuais: formData.recitativos_individuais || 0,
          quem_atendeu: formData.quem_atendeu || null,
          palavra_referencia: formData.palavra_referencia || null,
          oracoes: null,
        },
        presencas: selectedMembros.map((memberId) => {
          const member = memberById.get(memberId);
          return { id: crypto.randomUUID(), group_id: activeGroupId, reuniao_id: meetingId, membro_id: memberId, orou: membrosQueOraramSet.has(memberId), membro_nome: member?.nome ?? null, membro_faixa_etaria: member?.faixa_etaria ?? null, membro_cargos: member?.cargos ?? null };
        }),
      };
    };

    setLoading(true);

    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user?.id) throw new Error("Sessão indisponível.");
      const offlineRows = buildOfflineRows(authData.user.id);

      const { data: reuniao, error: reuniaoError } = await supabase
        .from("reunioes")
        .insert([
          {
            id: meetingId,
            group_id: activeGroupId,
            created_by_user_id: authData.user?.id ?? null,
            data: formData.data,
            tema: formData.tema,
            observacoes: formData.observacoes,
            // Etapa 2: número congelado da frequência (visitas e recitativos ficam fora).
            membros_presentes: selectedMembros.length,
            membros_ativos_no_registro: membros.filter((m) => m.ativo !== false).length,
            numero_visitas: formData.numero_visitas,
            recitativos_individuais: formData.recitativos_individuais || 0,
            quem_atendeu: formData.quem_atendeu || null,
            palavra_referencia: formData.palavra_referencia || null,
            // Mantemos o campo antigo de orações como nulo (agora o registro é por membro na lista)
            oracoes: null,
          },
        ])
        .select()
        .single();

      if (reuniaoError) throw reuniaoError;

      let presencas: Array<{ id: string; group_id: string; reuniao_id: string; membro_id: string; orou: boolean; membro_nome: string | null; membro_faixa_etaria: string | null; membro_cargos: string[] | null }> = [];
      if (selectedMembros.length > 0) {
        presencas = offlineRows.presencas;

        const { error: presencasError } = await supabase
          .from("presencas")
          .insert(presencas);

        if (presencasError) throw presencasError;
      }

      await deleteOfflineDraft(user!.id, activeGroupId, "meeting");

      toast.success("Reunião registrada com sucesso!");
      navigate("/reunioes");
    } catch (error) {
      console.error("Erro ao registrar reunião:", error);
      if (user?.id && activeGroupId && (status !== "online" || !navigator.onLine)) {
        const offlineRows = buildOfflineRows(user.id);
        await enqueueOfflineMutation({
          key: `${user.id}:${meetingId}`,
          userId: user.id,
          groupId: activeGroupId,
          createdAt: new Date().toISOString(),
          steps: [{ table: "reunioes", rows: [offlineRows.meeting] }, { table: "presencas", rows: offlineRows.presencas }],
        });
        await deleteOfflineDraft(user.id, activeGroupId, "meeting");
        setQueued(true);
        toast.info("Reunião salva no dispositivo e aguardando publicação.");
        navigate("/reunioes");
      } else {
        toast.error("Erro ao registrar reunião. O rascunho foi mantido neste dispositivo.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full h-full flex justify-start">
      <div className={cn("w-full px-3 md:px-6 py-3 md:py-6", isMobile && "h-full overflow-y-auto scrollbar-none")}
      >
        <form ref={formRef} onSubmit={handleSubmit} className={cn("space-y-4", isMobile && "space-y-3")}>
          <OfflineFormStatus saved={draftSaved} queued={queued} />
          <div className="flex flex-col gap-3 md:gap-4 md:flex-row md:items-stretch md:min-h-[360px]">
            <div className="md:flex-1 md:min-h-0">
              <Card className={cardClass}>
                <CardHeader className={isMobile ? "px-3 pb-2 pt-3" : undefined}>
                  <CardTitle>Informações da Reunião</CardTitle>
                </CardHeader>
                <CardContent className={cn("space-y-4", isMobile && "space-y-3 px-3 pb-3 pt-0")}>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                    <MeetingDateInput
                      value={formData.data}
                      required
                      onChange={(data) => setFormData({ ...formData, data })}
                    />

                    <div className="space-y-2">
                      <Label htmlFor="tema">Tema (opcional)</Label>
                      <Input
                        id="tema"
                        value={formData.tema}
                        onChange={(e) =>
                          setFormData({ ...formData, tema: e.target.value })
                        }
                        placeholder="Tema da reunião"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="observacoes">Observações (opcional)</Label>
                    <Textarea
                      id="observacoes"
                      value={formData.observacoes}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          observacoes: e.target.value,
                        })
                      }
                      placeholder="Observações sobre a reunião"
                      rows={3}
                      className={textareaClass}
                    />
                  </div>

                  {!isMobile && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="numero_visitas">Número de visitas</Label>
                        <Input
                          id="numero_visitas"
                          type="number"
                          min="0"
                          value={formData.numero_visitas}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              numero_visitas: parseInt(e.target.value) || 0,
                            })
                          }
                          placeholder="Número de visitantes presentes"
                          className={inputClass}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="recitativos_individuais">
                          Recitativos individuais (opcional)
                        </Label>
                        <Input
                          id="recitativos_individuais"
                          type="number"
                          min="0"
                          value={formData.recitativos_individuais}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              recitativos_individuais: parseInt(e.target.value) || 0,
                            })
                          }
                          placeholder="Número de recitativos individuais"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}


                  <div className="space-y-2">
                    <Label htmlFor="quem_atendeu">Quem atendeu (opcional)</Label>
                    <Input
                      id="quem_atendeu"
                      value={formData.quem_atendeu}
                      onChange={(e) =>
                        setFormData({ ...formData, quem_atendeu: e.target.value })
                      }
                      placeholder="Nome de quem atendeu"
                      maxLength={200}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="palavra_referencia">Palavra (opcional)</Label>
                    <Input
                      id="palavra_referencia"
                      value={formData.palavra_referencia}
                      onChange={(e) =>
                        setFormData({ ...formData, palavra_referencia: e.target.value })
                      }
                      placeholder="Ex: Salmos 23:1"
                      list="livros-biblia"
                      className={inputClass}
                    />
                    <datalist id="livros-biblia">
                      {Object.keys(bibliaLivros).map((livro) => (
                        <option key={livro} value={`${livro} `} />
                      ))}
                    </datalist>
                    <p className="text-xs text-muted-foreground">
                      Formato: Livro Capítulo:Versículo
                    </p>
                  </div>

                  {!isMobile && (
                    <div className="grid w-full grid-cols-2 gap-3 border-t border-border/45 pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full rounded-xl"
                        onClick={() => navigate("/reunioes")}
                        disabled={loading}
                      >
                        Cancelar
                      </Button>
                      <Button type="submit" className="w-full rounded-xl" disabled={loading}>
                        {loading ? "Salvando..." : "Salvar reunião"}
                      </Button>
                    </div>
                  )}

                  {/* Input de oração removido: agora é marcado diretamente na lista de presença */}
                </CardContent>
              </Card>
            </div>

            <div className="md:flex-[1.1] md:min-h-0">
              <Card className={cardClass}>
                <CardHeader className={isMobile ? "px-3 pb-2 pt-3" : undefined}>
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle className={isMobile ? "text-base" : ""}>Presenças</CardTitle>
                  </div>

                  {isMobile ? (
                    <p className="text-xs font-normal text-muted-foreground mt-1">
                      Presentes:{" "}
                      <span className="font-semibold text-foreground tabular-nums">{presenceCounts.presentes}</span>
                      {" "}• Total:{" "}
                      <span className="font-semibold text-foreground tabular-nums">{presenceCounts.total}</span>
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {selectedMembros.length} membros + {formData.numero_visitas} visitas ={" "}
                      {selectedMembros.length + formData.numero_visitas} total
                      {formData.recitativos_individuais > 0 && (
                        <span className="ml-2 text-primary font-semibold">
                          | Total Recitativos: {" "}
                          {selectedMembros.length +
                            formData.numero_visitas +
                            formData.recitativos_individuais}
                        </span>
                      )}
                    </p>
                  )}
                </CardHeader>
                <CardContent className={cn("space-y-4", isMobile && "space-y-3 px-3 pb-3 pt-0")}>
                  {isMobile && (
                    <div className="grid grid-cols-1 gap-3 rounded-3xl border border-border/55 bg-background/55 p-2.5">
                      <div className="space-y-2">
                        <Label htmlFor="numero_visitas">Número de visitas</Label>
                        <Input
                          id="numero_visitas"
                          type="number"
                          min="0"
                          value={formData.numero_visitas}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              numero_visitas: parseInt(e.target.value) || 0,
                            })
                          }
                          placeholder="Visitantes"
                          className={inputClass}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="recitativos_individuais">Recitativos individuais</Label>
                        <Input
                          id="recitativos_individuais"
                          type="number"
                          min="0"
                          value={formData.recitativos_individuais}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              recitativos_individuais: parseInt(e.target.value) || 0,
                            })
                          }
                          placeholder="Recitativos"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="Buscar membro..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          className={cn(inputClass, "pl-9")}
                        />
                      </div>

                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon"
                            className="relative h-12 w-12 flex-shrink-0 rounded-2xl border-border/60 bg-background/70"
                            aria-label="Filtros"
                          >
                            <Filter className="h-4 w-4" />
                            {(selectedCargos.length > 0 || selectedFaixas.length > 0) && (
                              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-medium leading-none text-primary-foreground">
                                {selectedCargos.length + selectedFaixas.length}
                              </span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          className="max-h-[min(42vh,24rem)] w-[calc(100vw-2rem)] max-w-80 overflow-y-auto rounded-3xl border-border/60 bg-background/98 p-3 shadow-[var(--shadow-card)] backdrop-blur-xl scrollbar-none supports-[backdrop-filter]:bg-background/94"
                          align="end"
                          sideOffset={10}
                        >
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="font-semibold text-sm">Filtros</h4>
                              {(selectedCargos.length > 0 || selectedFaixas.length > 0) && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={clearFilters}
                                  className="h-8 rounded-xl px-2 text-xs"
                                >
                                  Limpar
                                </Button>
                              )}
                            </div>

                            <div className="space-y-2">
                              <Label className="text-sm font-medium">Cargos</Label>
                              <div className="space-y-1.5 max-h-[200px] overflow-y-auto scrollbar-none rounded-2xl border border-border/45 bg-card/60 p-2">
                                {cargosDisponiveis.map((cargo) => (
                                  <div key={cargo.id} className="flex items-center space-x-2 rounded-xl px-2 py-1.5 hover:bg-accent/25">
                                    <Checkbox
                                      id={`filter-cargo-${cargo.id}`}
                                      checked={selectedCargos.includes(cargo.nome)}
                                      onCheckedChange={() => toggleCargo(cargo.nome)}
                                    />
                                    <label
                                      htmlFor={`filter-cargo-${cargo.id}`}
                                      className="text-sm leading-none cursor-pointer"
                                    >
                                      {cargo.nome}
                                    </label>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <Label className="text-sm font-medium">Faixa etária</Label>
                              <div className="space-y-1.5 rounded-2xl border border-border/45 bg-card/60 p-2">
                                {faixasEtarias.map((faixa) => (
                                  <div key={faixa} className="flex items-center space-x-2 rounded-xl px-2 py-1.5 hover:bg-accent/25">
                                    <Checkbox
                                      id={`filter-faixa-${faixa}`}
                                      checked={selectedFaixas.includes(faixa)}
                                      onCheckedChange={() => toggleFaixa(faixa)}
                                    />
                                    <label
                                      htmlFor={`filter-faixa-${faixa}`}
                                      className="text-sm leading-none cursor-pointer"
                                    >
                                      {faixa}
                                    </label>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>

                    {(selectedCargos.length > 0 || selectedFaixas.length > 0) && (
                      <div className="flex flex-wrap gap-2">
                        {selectedCargos.map((cargo) => (
                          <Badge key={cargo} variant="secondary" className="gap-1 rounded-full">
                            {cargo}
                            <X className="h-3 w-3 cursor-pointer" onClick={() => removeCargo(cargo)} />
                          </Badge>
                        ))}
                        {selectedFaixas.map((faixa) => (
                          <Badge key={faixa} variant="secondary" className="gap-1 rounded-full">
                            {faixa}
                            <X className="h-3 w-3 cursor-pointer" onClick={() => removeFaixa(faixa)} />
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 max-h-[400px] overflow-y-auto scrollbar-none">
                    {membrosLoading && (
                      <>
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div
                            key={i}
                            className="flex items-center gap-3 p-2.5 rounded-2xl border border-border/40 bg-card"
                          >
                            <div className="h-9 w-9 rounded-xl bg-muted" />
                            <div className="flex-1">
                              <div className="h-3 w-2/3 rounded bg-muted" />
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                    {!membrosLoading &&
                      filteredMembros.map((membro) => {
                        const isSelected = selectedMembros.includes(membro.id);
                        const isOrou = membrosQueOraramSet.has(membro.id);
                        return (
                          <div
                            key={membro.id}
                            className={cn(
                              "flex items-center gap-3 rounded-2xl border border-border/55 bg-background/60 p-2.5 cursor-pointer transition hover:bg-accent/35",
                              isSelected && "border-primary bg-primary/5",
                            )}
                            onClick={() => toggleMembro(membro.id)}
                          >
                            <Avatar className="h-10 w-10 flex-shrink-0 rounded-2xl">
                              <AvatarImage className="rounded-2xl object-cover" src={membro.foto_url || undefined} alt={membro.nome} />
                              <AvatarFallback className="rounded-2xl bg-primary/10 text-primary text-xs">
                                {membro.nome.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>

                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{membro.nome}</p>
                            </div>

                            {isSelected && isOrou && (
                              <Badge variant="secondary" className="text-[10px] px-2 py-0.5">
                                Orou
                              </Badge>
                            )}

                            <div className="flex-shrink-0 h-4 w-4 rounded-full border border-border flex items-center justify-center bg-background">
                              {isSelected && <span className="h-2 w-2 rounded-full bg-primary" />}
                            </div>
                          </div>
                        );
                      })}

                    {!membrosLoading && filteredMembros.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        Nenhum membro encontrado
                      </p>
                    )}
                  </div>

                  <PrayerMemberPicker
                    members={membros}
                    presentMemberIds={selectedMembros}
                    prayingMemberIds={membrosQueOraram}
                    onChange={setMembrosQueOraram}
                  />
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="h-[calc(env(safe-area-inset-bottom)+12rem)] md:hidden" aria-hidden="true" />
        </form>
      </div>

      <MobileActionBar floating>
        <Button type="button" variant="outline" onClick={() => navigate("/reunioes")} disabled={loading}>
          Cancelar
        </Button>
        <Button type="button" onClick={() => formRef.current?.requestSubmit()} disabled={loading}>
          {loading ? "Salvando..." : "Salvar"}
        </Button>
      </MobileActionBar>
    </div>
  );
};

export default NovaReuniao;
