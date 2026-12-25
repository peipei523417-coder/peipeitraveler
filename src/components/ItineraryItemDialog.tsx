import { useState, useEffect, useRef } from "react";
import { ItineraryItem, HighlightColor } from "@/types/travel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Clock, CalendarArrowUp, ChevronRight, Image as ImageIcon, Palette, AlertCircle, MapPin, DollarSign, Users, Camera as CameraIcon, FileImage, Link as LinkIcon, Plus, Minus } from "lucide-react";

import { GoogleMapsInput } from "@/components/GoogleMapsInput";
import { SimpleTimePicker, getNextAvailableTime, isTimeBefore } from "@/components/SimpleTimePicker";
import { HighlightColorPicker } from "@/components/HighlightColorPicker";
import { hasTimeConflict, findOverlappingItem } from "@/lib/time-validation";
import { sanitizeMapUrl } from "@/utils/mapLink";
import { useTranslation } from "react-i18next";
import { Switch } from "@/components/ui/switch";
import { ProjectCurrency, AmountFields, currencyDecimals, parseAmountInput, roundTo, itemAmounts, formatAmount } from "@/lib/currency";
import { cn } from "@/lib/utils";


export interface MoveDayOption {
  dayNumber: number;
  label: string;
  items: ItineraryItem[];
}

interface ItineraryItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (item: Omit<ItineraryItem, "id">, imageFile?: File) => void;
  initialData?: ItineraryItem;
  mode: "create" | "edit";
  suggestedStartTime?: string;
  existingItems?: ItineraryItem[]; // For overlap checking
  /** Edit mode only: days of the current project, used by "Move date". */
  moveDayOptions?: MoveDayOption[];
  currentDayNumber?: number;
  /** Edit mode only: moves the existing row to another day (day_number only). */
  onMoveToDay?: (targetDayNumber: number) => void | Promise<void>;
  /**
   * Optional project dual-currency config. When null/undefined the budget
   * field keeps its existing TWD-only behaviour, unchanged.
   */
  currency?: ProjectCurrency | null;
}


export function ItineraryItemDialog({
  open,
  onOpenChange,
  onSubmit,
  initialData,
  mode,
  suggestedStartTime,
  existingItems = [],
  moveDayOptions = [],
  currentDayNumber,
  onMoveToDay,
  currency,
}: ItineraryItemDialogProps) {
  const { t } = useTranslation();
  const [useTime, setUseTime] = useState(!!initialData?.startTime);
  const [startTime, setStartTime] = useState(initialData?.startTime || suggestedStartTime || "09:00");
  const [endTime, setEndTime] = useState(initialData?.endTime || "10:00");
  const [description, setDescription] = useState(initialData?.description || "");
  const [googleMapsUrl, setGoogleMapsUrl] = useState(initialData?.googleMapsUrl || "");
  const [relatedLink, setRelatedLink] = useState(initialData?.relatedLink || "");
  const [relatedLinkExpanded, setRelatedLinkExpanded] = useState(!!initialData?.relatedLink);
  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl || "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [highlightColor, setHighlightColor] = useState<HighlightColor>(
    initialData?.highlightColor || "none"
  );
  const [price, setPrice] = useState<string>(initialData?.price?.toString() || "");
  const [persons, setPersons] = useState<string>(initialData?.persons?.toString() || "1");
  // Local-currency input. When the user types here, it becomes the exact
  // original amount (persisted); TWD is then only a derived reference.
  const [localPrice, setLocalPrice] = useState<string>("");
  // Which amount field the user last edited in this session (null = untouched).
  const [amountSource, setAmountSource] = useState<"twd" | "local" | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [mapUrlInvalid, setMapUrlInvalid] = useState(false);
  const [overlapWarningOpen, setOverlapWarningOpen] = useState(false);
  const [overlappingItemDesc, setOverlappingItemDesc] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);


  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [moving, setMoving] = useState(false);

  const canMoveDate =
    mode === "edit" && !!onMoveToDay && !!initialData && moveDayOptions.length > 1;
  const currentDayLabel =
    moveDayOptions.find((d) => d.dayNumber === currentDayNumber)?.label ?? "";

  useEffect(() => {
    if (!open) setMoveSheetOpen(false);
  }, [open]);

  const handleMoveToDay = async (target: MoveDayOption) => {
    if (!initialData || !onMoveToDay || moving) return;
    const savedStart = initialData.startTime;
    const savedEnd = initialData.endTime;
    // Timed items must not collide on the target day — reuse existing rules/UI.
    if (savedStart && savedEnd) {
      const overlapping = findOverlappingItem(target.items, savedStart, savedEnd, initialData.id);
      if (overlapping || hasTimeConflict(target.items, savedStart, savedEnd, initialData.id)) {
        if (overlapping) {
          setOverlappingItemDesc(
            `${overlapping.startTime} - ${overlapping.endTime}: ${overlapping.description}`
          );
        }
        setMoveSheetOpen(false);
        setOverlapWarningOpen(true);
        return;
      }
    }
    setMoving(true);
    try {
      await onMoveToDay(target.dayNumber);
      setMoveSheetOpen(false);
      onOpenChange(false);
    } finally {
      setMoving(false);
    }
  };

  // Initialize form only when the dialog opens (closed -> open) or when the
  // edited item ID actually changes. Parent rerenders / realtime / a changed
  // suggestedStartTime must never reset what the user is typing.
  const initKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      initKeyRef.current = null;
      return;
    }
    const key = initialData ? `edit:${(initialData as any).id ?? "noid"}` : "create";
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;

    if (initialData) {
      setUseTime(!!initialData.startTime);
      setStartTime(initialData.startTime || "09:00");
      setEndTime(initialData.endTime || "10:00");
      setDescription(initialData.description);
      setGoogleMapsUrl(initialData.googleMapsUrl || "");
      setRelatedLink(initialData.relatedLink || "");
      setRelatedLinkExpanded(!!initialData.relatedLink);
      setImageUrl(initialData.imageUrl || "");

      setHighlightColor(initialData.highlightColor || "none");
      setPersons(initialData.persons?.toString() || "1");
      setAmountSource(null);
      const init = itemAmounts(initialData, currency);
      const oc = (initialData.originalCurrency || "").toUpperCase();
      const hasOrig = typeof initialData.originalAmount === "number" && initialData.originalAmount > 0;
      setPrice(hasOrig && oc === "TWD" ? String(initialData.originalAmount) : init.twd > 0 ? String(init.twd) : "");
      if (currency) {
        setLocalPrice(
          hasOrig && oc === currency.code.toUpperCase()
            ? String(initialData.originalAmount)
            : init.local && init.local > 0 ? String(init.local) : ""
        );
      } else {
        setLocalPrice("");
      }
    } else {
      // Use suggested start time if available
      const defaultStart = suggestedStartTime || "09:00";
      setUseTime(true); // Default to time ON for new items
      setStartTime(defaultStart);
      setEndTime(getNextAvailableTime(defaultStart));
      setDescription("");
      setGoogleMapsUrl("");
      setRelatedLink("");
      setRelatedLinkExpanded(false);
      setImageUrl("");

      setHighlightColor("none");
      setPrice("");
      setPersons("1");
      setLocalPrice("");
      setAmountSource(null);
    }
    setTimeError(null);
    setMapUrlInvalid(false);
  }, [initialData, open, suggestedStartTime]);

  // Validate time when start or end time changes
  useEffect(() => {
    if (useTime && (isTimeBefore(endTime, startTime) || endTime === startTime)) {
      setTimeError(t("endTimeError") || "結束時間必須晚於開始時間");
    } else {
      setTimeError(null);
    }
  }, [startTime, endTime, useTime, t]);

  // Auto-adjust end time when start time changes
  const handleStartTimeChange = (newStartTime: string) => {
    setStartTime(newStartTime);
    // If current end time is before or equal to new start time, auto-adjust
    if (isTimeBefore(endTime, newStartTime) || endTime === newStartTime) {
      setEndTime(getNextAvailableTime(newStartTime));
    }
  };

  const localDecimals = currency ? currencyDecimals(currency.code) : 0;

  /**
   * Amount fields to persist. Untouched amounts in edit mode are passed through
   * verbatim, so opening/saving never re-converts or rewrites the original.
   */
  const draftAmount = (): AmountFields => {
    const personsNum = parseInt(persons, 10) || 1;
    if (amountSource === null && mode === "edit" && initialData) {
      return {
        price: initialData.price ?? null,
        persons: personsNum,
        originalAmount: initialData.originalAmount ?? null,
        originalCurrency: initialData.originalCurrency ?? null,
        exchangeRateSnapshot: initialData.exchangeRateSnapshot ?? null,
      };
    }
    const none = { originalAmount: null, originalCurrency: null, exchangeRateSnapshot: null };
    if (amountSource === "local" && currency) {
      const amt = parseAmountInput(localPrice, localDecimals);
      if (!amt || amt <= 0) return { price: null, persons: personsNum, ...none };
      return {
        price: Math.max(1, Math.round(roundTo(amt / currency.rate, 6))),
        persons: personsNum,
        originalAmount: amt,
        originalCurrency: currency.code.toUpperCase(),
        exchangeRateSnapshot: currency.rate,
      };
    }
    const twd = parseAmountInput(price, 0);
    if (!twd || twd <= 0) return { price: null, persons: personsNum, ...none };
    if (currency) {
      return { price: twd, persons: personsNum, originalAmount: twd, originalCurrency: "TWD", exchangeRateSnapshot: 1 };
    }
    return { price: twd, persons: personsNum, ...none };
  };

  const draft = draftAmount();
  const draftNums = itemAmounts(draft, currency);
  const perPersonCost: number | null = draftNums.twd > 0 || (draftNums.local ?? 0) > 0 ? draftNums.twdPer : null;

  const handlePriceChange = (value: string) => {
    setPrice(value);
    setAmountSource("twd");
    if (!currency) return;
    const n = parseAmountInput(value, 0);
    setLocalPrice(n && n > 0 ? String(roundTo(n * currency.rate, localDecimals)) : "");
  };

  const handleLocalPriceChange = (value: string) => {
    setLocalPrice(value);
    setAmountSource("local");
    if (!currency) return;
    const n = parseAmountInput(value, localDecimals);
    setPrice(n && n > 0 ? String(Math.max(1, Math.round(roundTo(n / currency.rate, 6)))) : "");
  };

  const handleSubmit = () => {
    if (!description.trim()) return;
    if (useTime && timeError) return;
    if (mapUrlInvalid) return;
    
    // Check for time overlap using array.some() - only if time is enabled
    if (useTime) {
      const excludeId = mode === "edit" ? initialData?.id : undefined;
      if (hasTimeConflict(existingItems, startTime, endTime, excludeId)) {
        const overlapping = findOverlappingItem(existingItems, startTime, endTime, excludeId);
        if (overlapping) {
          setOverlappingItemDesc(`${overlapping.startTime} - ${overlapping.endTime}: ${overlapping.description}`);
          setOverlapWarningOpen(true);
          return;
        }
      }
    }
    
    submitItem();
  };

  const submitItem = () => {
    const amount = draftAmount();
    const personsNum = parseInt(persons, 10) || 1;
    const cleanMapUrl = sanitizeMapUrl(googleMapsUrl);
    
    // If there's a new file, pass it along; don't store base64/blob URL in imageUrl
    // Use null (not undefined) when image is explicitly cleared, so the DB update happens
    let itemImageUrl: string | undefined | null;
    if (imageFile) {
      itemImageUrl = undefined; // will be replaced by uploaded URL
    } else if (imageUrl.trim()) {
      itemImageUrl = imageUrl.trim();
    } else {
      // Image was explicitly cleared — pass null so it gets written to DB
      itemImageUrl = null;
    }
    
    // Normalize related link — accept empty or a URL-like string; store trimmed.
    const trimmedRelated = relatedLink.trim();

    onSubmit({
      startTime: useTime ? startTime : "",
      endTime: useTime ? endTime : "",
      description: description.trim(),
      googleMapsUrl: cleanMapUrl || undefined,
      relatedLink: trimmedRelated || undefined,
      imageUrl: itemImageUrl as string | undefined,
      highlightColor: highlightColor,
      // null (not undefined) when cleared, so the DB write actually clears it.
      price: (amount.price && amount.price > 0 ? amount.price : null) as number | undefined,
      persons: personsNum > 0 ? personsNum : 1,
      originalAmount: amount.originalAmount ?? null,
      originalCurrency: amount.originalCurrency ?? null,
      exchangeRateSnapshot: amount.exchangeRateSnapshot ?? null,
    }, imageFile || undefined);
    
    // Reset form
    setUseTime(false);
    setStartTime("09:00");
    setEndTime("10:00");
    setDescription("");
    setGoogleMapsUrl("");
    setRelatedLink("");
    setImageUrl("");
    setImageFile(null);
    setHighlightColor("none");
    setPrice("");
    setPersons("1");
    setLocalPrice("");
    onOpenChange(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Store the File object for later upload to Storage
    setImageFile(file);
    // Create a local preview URL (not stored in DB)
    const previewUrl = URL.createObjectURL(file);
    setImageUrl(previewUrl);
  };

  const isNative = () => !!(window as any).Capacitor?.isNativePlatform?.();

  const dataUrlToFile = async (dataUrl: string, filename: string): Promise<File> => {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return new File([blob], filename, { type: blob.type || "image/jpeg" });
  };

  const pickFromCameraNative = async () => {
    try {
      const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
      const photo = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      });
      if (photo.dataUrl) {
        const file = await dataUrlToFile(photo.dataUrl, `item_${Date.now()}.jpg`);
        setImageFile(file);
        setImageUrl(photo.dataUrl);
      }
    } catch {
      // user cancelled — silent
    }
  };

  const pickFromLibraryNative = async () => {
    try {
      const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
      const photo = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Photos,
      });
      if (photo.dataUrl) {
        const file = await dataUrlToFile(photo.dataUrl, `item_${Date.now()}.jpg`);
        setImageFile(file);
        setImageUrl(photo.dataUrl);
      }
    } catch {
      // user cancelled — silent
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [imageSheetOpen, setImageSheetOpen] = useState(false);

  const handleTakePhoto = () => {
    setImageSheetOpen(false);
    if (isNative()) pickFromCameraNative();
    else cameraInputRef.current?.click();
  };

  const handlePickLibrary = () => {
    setImageSheetOpen(false);
    if (isNative()) pickFromLibraryNative();
    else fileInputRef.current?.click();
  };

  const handlePickFile = () => {
    setImageSheetOpen(false);
    fileInputRef.current?.click();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          // Tapping a tutorial bubble must not count as "tapped outside the form".
          onInteractOutside={(e) => {
            if ((e.target as Element | null)?.closest?.("[data-coach-mark]")) e.preventDefault();
          }}
          className="sm:max-w-md rounded-2xl max-h-[92dvh] sm:max-h-[90vh] overflow-hidden overflow-x-hidden flex flex-col p-0 gap-0 touch-manipulation w-[calc(100vw-1rem)] max-w-md">
          <DialogHeader className="shrink-0 px-5 pt-3 pb-2 sm:px-6 sm:pt-6 sm:pb-3 border-b border-border bg-background">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pr-8">
              <DialogTitle className="text-lg sm:text-xl">
                {mode === "create" ? t("addItem") : t("editItem")}
              </DialogTitle>
              {canMoveDate && (
                <button
                  type="button"
                  data-coach="move-date"
                  onClick={() => setMoveSheetOpen(true)}
                  aria-haspopup="dialog"
                  className="inline-flex min-h-11 max-w-full items-center justify-center gap-1.5 rounded-full border py-1.5 pl-3 pr-2 text-[15px] font-semibold leading-5 touch-manipulation active:brightness-95 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                  style={{ backgroundColor: "#FFE9CC", borderColor: "#FDBA74", color: "#A84405" }}
                >
                  <CalendarArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t("moveDate")}</span>
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </DialogHeader>


          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 min-[390px]:px-5 py-2 sm:px-6 sm:py-3">
            <div className="space-y-2.5 sm:space-y-3">
            {/* Time Toggle and Range - First priority */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  {t("timeOptional")}
                </Label>
                <Switch 
                  checked={useTime} 
                  onCheckedChange={setUseTime}
                />
              </div>
              
              {useTime && (
                <div className="flex items-center gap-1.5 min-[390px]:gap-3 mt-1.5">
                  <SimpleTimePicker value={startTime} onChange={handleStartTimeChange} />
                  <span className="text-foreground font-bold">-</span>
                  <SimpleTimePicker 
                    value={endTime} 
                    onChange={setEndTime}
                    minTime={getNextAvailableTime(startTime)}
                  />
                </div>
              )}
              
              {useTime && timeError && (
                <div className="flex items-center gap-1.5 text-destructive text-sm">
                  <AlertCircle className="w-4 h-4" />
                  <span>{timeError}</span>
                </div>
              )}
            </div>

            {/* Description - Second priority */}
            <div className="space-y-1.5">
              <Label htmlFor="description" className="text-sm font-bold">
                {t("description")}
              </Label>
              <Textarea
                id="description"
                placeholder={t("descriptionPlaceholder")}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="rounded-xl min-h-[56px] sm:min-h-[80px] resize-none text-base"
              />
            </div>
            
            {/* Budget Section */}
            <div className="space-y-1.5">
              <Label className="text-sm font-bold flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                {t("price")} ({t("persons")}: <Users className="w-3 h-3 inline" />)
              </Label>
              <div className="flex flex-nowrap items-center gap-1 min-[360px]:gap-1.5 w-full min-w-0">
                {currency && <span className="shrink-0 text-sm text-muted-foreground">NT$</span>}
                <Input
                  type="number"
                  inputMode="decimal"
                  placeholder={t("price")}
                  value={price}
                  onChange={(e) => handlePriceChange(e.target.value)}
                  className={cn(
                    "rounded-xl text-base h-10 px-2 min-w-0",
                    currency ? "flex-[3_1_0%]" : "flex-[0_1_7rem]"
                  )}
                  min="0"
                />
                {currency && (
                  <>
                    <span className="shrink-0 text-sm text-muted-foreground">≈</span>
                    <span className="shrink-0 text-sm text-muted-foreground">{currency.symbol}</span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      placeholder={currency.code}
                      step={localDecimals > 0 ? String(1 / Math.pow(10, localDecimals)) : "1"}
                      value={localPrice}
                      onChange={(e) => handleLocalPriceChange(e.target.value)}
                      className="rounded-xl text-base h-10 px-2 min-w-0 flex-[2_1_0%]"
                      min="0"
                    />
                  </>
                )}
                <span className="shrink-0 text-foreground font-bold">/</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  placeholder="1"
                  value={persons}
                  onChange={(e) => setPersons(e.target.value)}
                  className="rounded-xl text-base h-10 px-1 text-center min-w-0 w-11 shrink-0"
                  min="1"
                />
                <span className="shrink-0 whitespace-nowrap text-sm text-muted-foreground">{t("personsUnit")}</span>
              </div>
              {perPersonCost !== null && (
                <div className="text-sm text-muted-foreground break-words">
                  ={" "}
                  <span className="font-bold text-primary">
                    {currency
                      ? `NT$${perPersonCost.toLocaleString()} ≈ ${currency.symbol}${formatAmount(draftNums.localPer ?? 0, draftNums.decimals)}`
                      : `$${perPersonCost}`}
                  </span>{" "}
                  {t("perPerson")}
                </div>
              )}
            </div>
            
            {/* Highlight Color */}
            <div className="space-y-1.5">
              <Label className="text-sm font-bold flex items-center gap-2">
                <Palette className="w-4 h-4" />
                {t("highlightColor")}
              </Label>
              <HighlightColorPicker 
                value={highlightColor} 
                onChange={setHighlightColor} 
              />
            </div>
            
            {/* Google Maps - Dual Mode Input */}
            <div className="space-y-1.5">
              <Label className="text-sm font-bold flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                {t("locationLinkOptional")}
              </Label>
              <GoogleMapsInput
                value={googleMapsUrl}
                onChange={setGoogleMapsUrl}
                onInvalidChange={setMapUrlInvalid}
              />
            </div>

            {/* Related Link (optional external URL like booking pages, articles) — collapsed by default */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 min-h-[36px]">
                <Label htmlFor="related-link" className="text-sm font-bold flex items-center gap-2">
                  <LinkIcon className="w-4 h-4" />
                  {t("relatedLinkOptional")}
                </Label>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-expanded={relatedLinkExpanded}
                  aria-controls="related-link"
                  onClick={() => {
                    setRelatedLinkExpanded((prev) => {
                      const next = !prev;
                      if (!next) setRelatedLink("");
                      return next;
                    });
                  }}
                  className="h-10 w-10 rounded-full touch-manipulation -my-1"
                >
                  {relatedLinkExpanded ? <Minus className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                </Button>
              </div>
              {relatedLinkExpanded && (
                <Input
                  id="related-link"
                  type="url"
                  inputMode="url"
                  placeholder={t("relatedLinkPlaceholder")}
                  value={relatedLink}
                  onChange={(e) => setRelatedLink(e.target.value)}
                  className="rounded-xl text-base"
                />
              )}
            </div>

            {/* Image Upload — collapsed by default; tapping + opens the picker directly */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 min-h-[36px]">
                <Label className="text-sm font-bold flex items-center gap-2">
                  <ImageIcon className="w-4 h-4" />
                  {t("imageOptional")}
                </Label>
                {!imageUrl && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setImageSheetOpen(true)}
                    className="h-10 w-10 rounded-full touch-manipulation -my-1"
                    aria-label={t("chooseFile")}
                  >
                    <Plus className="w-5 h-5" />
                  </Button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageUpload}
                className="hidden"
              />
              {imageUrl && (
                <div className="relative">
                  <img
                    src={imageUrl}
                    alt="Preview"
                    className="w-full h-24 sm:h-32 object-cover rounded-xl border border-border"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    className="absolute top-2 right-2 rounded-lg min-h-[44px] min-w-[44px] touch-manipulation"
                    onClick={() => { setImageUrl(""); setImageFile(null); }}
                  >
                    {t("delete")}
                  </Button>
                </div>
              )}
            </div>
            </div>
          </div>

          <DialogFooter
            className="shrink-0 flex-row w-full gap-3 px-5 sm:px-6 py-2.5 border-t border-border bg-background"
            style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
          >
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="rounded-xl min-h-[48px] flex-1 basis-0 touch-manipulation"
            >
              {t("cancel")}
            </Button>
            <Button
              onClick={() => { if (submitting) return; setSubmitting(true); try { handleSubmit(); } finally { setTimeout(() => setSubmitting(false), 400); } }}
              disabled={submitting || !description.trim() || (useTime && !!timeError) || mapUrlInvalid}
              className="samoyed-button rounded-xl min-h-[48px] flex-1 basis-0 touch-manipulation"
            >
              {mode === "create" ? t("add") : t("save")}
            </Button>
          </DialogFooter>

        </DialogContent>
      </Dialog>

      {/* Overlap Warning Dialog */}
      <AlertDialog open={overlapWarningOpen} onOpenChange={setOverlapWarningOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="w-5 h-5" />
              {t("timeConflictTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-foreground">
              {t("timeConflictDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction 
              onClick={() => setOverlapWarningOpen(false)}
              className="samoyed-button rounded-xl"
            >
              {t("gotIt")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Image source selection sheet — Traditional Chinese, replaces native English picker */}
      <Sheet open={imageSheetOpen} onOpenChange={setImageSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle className="text-center">{t("chooseFile")}</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-2 py-4">
            <Button variant="outline" className="w-full justify-center gap-2 h-12 rounded-xl" onClick={handlePickLibrary}>
              <ImageIcon className="w-5 h-5" />{t("choosePhotoLibrary")}
            </Button>
            <Button variant="outline" className="w-full justify-center gap-2 h-12 rounded-xl" onClick={handleTakePhoto}>
              <CameraIcon className="w-5 h-5" />{t("takePhoto")}
            </Button>
            <Button variant="outline" className="w-full justify-center gap-2 h-12 rounded-xl" onClick={handlePickFile}>
              <FileImage className="w-5 h-5" />{t("chooseFile")}
            </Button>
            <Button variant="ghost" className="w-full justify-center h-12 rounded-xl mt-1" onClick={() => setImageSheetOpen(false)}>
              {t("cancel")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Move date sheet — edit mode only */}
      <Sheet open={moveSheetOpen} onOpenChange={setMoveSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl max-h-[70dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-center">{t("moveDate")}</SheetTitle>
          </SheetHeader>
          <p className="text-sm text-muted-foreground text-center pt-1">
            {t("currentDate")}: {currentDayLabel}
          </p>
          <div className="flex flex-col gap-2 py-4">
            <p className="text-sm font-bold">{t("moveTo")}</p>
            {moveDayOptions
              .filter((d) => d.dayNumber !== currentDayNumber)
              .map((d) => (
                <Button
                  key={d.dayNumber}
                  variant="outline"
                  disabled={moving}
                  className="w-full justify-start h-12 rounded-xl"
                  onClick={() => void handleMoveToDay(d)}
                >
                  {d.label}
                </Button>
              ))}
            <Button variant="ghost" className="w-full justify-center h-12 rounded-xl mt-1"
              onClick={() => setMoveSheetOpen(false)} disabled={moving}>
              {t("cancel")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
