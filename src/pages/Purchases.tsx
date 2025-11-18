import { useState } from "react";
import { useApp } from "@/contexts/AppContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ShoppingCart, Trash2 } from "lucide-react";
import { Depot, PurchaseItem } from "@/types";
import { toast } from "sonner";
import { isReactiveType } from "@/lib/utils";

const depots: Depot[] = ["A", "B", "C"];

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("fr-MA", {
    style: "currency",
    currency: "MAD",
    minimumFractionDigits: 2,
  }).format(value);

const calculateTotals = (items: PurchaseItem[]) => {
  const totalHT = items.reduce((sum, item) => sum + item.total, 0);
  const tva = totalHT * 0.2;
  const totalTTC = totalHT + tva;
  return { totalHT, tva, totalTTC };
};

const Purchases = () => {
  const { suppliers, purchaseCounter, createPurchase } = useApp();

  const [productCode, setProductCode] = useState("");
  const [productName, setProductName] = useState("");
  const [productType, setProductType] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [quantities, setQuantities] = useState<Record<Depot, string>>({ A: "", B: "", C: "" });
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const generatePurchaseCode = () => {
    const year = new Date().getFullYear();
    return `ACH-${year}-${String(purchaseCounter + 1).padStart(4, "0")}`;
  };

  const handleAddItem = () => {
    const trimmedCode = productCode.trim();
    const trimmedName = productName.trim();
    const trimmedType = productType.trim();

    if (!trimmedCode || !trimmedName || !trimmedType) {
      toast.error("Code, désignation et type de produit sont obligatoires.");
      return;
    }

    const parsedPrice = Number(unitPrice.trim());
    if (Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      toast.error("Le prix doit être supérieur à 0.");
      return;
    }

    const isReactive = isReactiveType(trimmedType);

    let quantity = 0;
    let quantityPerDepot: Partial<Record<Depot, number>> | undefined;

    if (isReactive) {
      quantity = 1;
    } else {
      const perDepot: Partial<Record<Depot, number>> = {};
      depots.forEach((depot) => {
        const raw = quantities[depot];
        const parsed = raw ? parseInt(raw, 10) : 0;
        if (!Number.isNaN(parsed) && parsed > 0) {
          perDepot[depot] = parsed;
          quantity += parsed;
        }
      });

      if (quantity <= 0) {
        toast.error("Indiquez une quantité pour au moins un dépôt.");
        return;
      }
      quantityPerDepot = perDepot;
    }

    const newItem: PurchaseItem = {
      id: crypto.randomUUID(),
      productId: "",
      productCode: trimmedCode,
      designation: trimmedName,
      productType: trimmedType,
      quantity,
      unitPrice: parsedPrice,
      total: parsedPrice * quantity,
      quantityPerDepot,
      reactiveStartDate: null,
      reactiveEndDate: null,
    };

    setItems((prev) => [...prev, newItem]);
    setProductCode("");
    setProductName("");
    setProductType("");
    setUnitPrice("");
    setQuantities({ A: "", B: "", C: "" });
    toast.success("Produit ajouté au panier.");
  };

  const handleRemoveItem = (itemId: string | undefined) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleSubmit = async () => {
    const supplier = suppliers.find((sup) => sup.id === selectedSupplierId);
    if (!supplier) {
      toast.error("Veuillez sélectionner un fournisseur.");
      return;
    }
    if (items.length === 0) {
      toast.error("Ajoutez au moins un produit au panier.");
      return;
    }

    setIsSubmitting(true);
    const { totalHT, tva, totalTTC } = calculateTotals(items);

    try {
      await createPurchase({
        purchase: {
          code: generatePurchaseCode(),
          supplierId: supplier.id,
          supplierName: supplier.name,
          purchaseDate: new Date().toISOString(),
          notes: notes.trim() ? notes : null,
          items,
          totalHT,
          tva,
          totalTTC,
        },
        updatedProducts: [],
      });

      setItems([]);
      setProductCode("");
      setProductName("");
      setProductType("");
      setUnitPrice("");
      setQuantities({ A: "", B: "", C: "" });
      setNotes("");
      setSelectedSupplierId("");
      toast.success("Achat enregistré.");
    } catch (error) {
      console.error("Erreur lors de l'enregistrement de l'achat:", error);
      toast.error("Impossible d'enregistrer l'achat.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const totals = calculateTotals(items);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Enregistrer un achat</h1>
          <p className="text-muted-foreground">Ajoutez les produits reçus puis sélectionnez un fournisseur.</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Ajouter un produit</CardTitle>
              <CardDescription>Saisissez les détails de l'article reçu.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="product-code">Code produit *</Label>
                  <Input
                    id="product-code"
                    value={productCode}
                    onChange={(event) => setProductCode(event.target.value)}
                    placeholder="Ex: PRD-001"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="product-name">Nom du produit *</Label>
                  <Input
                    id="product-name"
                    value={productName}
                    onChange={(event) => setProductName(event.target.value)}
                    placeholder="Désignation du produit"
                  />
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="product-type">Type de produit *</Label>
                <Input
                  id="product-type"
                  value={productType}
                  onChange={(event) => setProductType(event.target.value)}
                  placeholder="physique, reactif..."
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="unit-price">Prix d'achat (DH) *</Label>
                <Input
                  id="unit-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={unitPrice}
                  onChange={(event) => setUnitPrice(event.target.value)}
                  placeholder="0.00"
                />
              </div>

              {!isReactiveType(productType.trim()) ? (
                <div className="grid gap-4 md:grid-cols-3">
                  {depots.map((depot) => (
                    <div className="grid gap-2" key={depot}>
                      <Label htmlFor={`qty-${depot}`}>Quantité dépôt {depot}</Label>
                      <Input
                        id={`qty-${depot}`}
                        type="number"
                        min="0"
                        value={quantities[depot]}
                        onChange={(event) =>
                          setQuantities((prev) => ({
                            ...prev,
                            [depot]: event.target.value,
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Produit réactif : la quantité est fixée à 1 et la répartition par dépôt n'est pas nécessaire.
                </p>
              )}

              <div className="flex justify-end">
                <Button type="button" onClick={handleAddItem}>
                  Ajouter au panier
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Panier</CardTitle>
              <CardDescription>Produits à enregistrer.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produit</TableHead>
                      <TableHead>Quantité</TableHead>
                      <TableHead>Prix</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          Aucun article dans le panier.
                        </TableCell>
                      </TableRow>
                    ) : (
                      items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <div className="font-semibold">{item.designation}</div>
                            <div className="text-sm text-muted-foreground">{item.productCode}</div>
                            <div className="text-xs text-muted-foreground">Type : {item.productType}</div>
                          </TableCell>
                          <TableCell>{item.quantity}</TableCell>
                          <TableCell>{formatCurrency(item.unitPrice)}</TableCell>
                          <TableCell>{formatCurrency(item.total)}</TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="sm" onClick={() => handleRemoveItem(item.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Fournisseur</CardTitle>
              <CardDescription>Choisissez le fournisseur concerné.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2">
                <Label>Fournisseur *</Label>
                <Select value={selectedSupplierId} onValueChange={setSelectedSupplierId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un fournisseur" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Commentaires ou références..."
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Récapitulatif</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span>Total HT</span>
                  <span className="font-semibold">{formatCurrency(totals.totalHT)}</span>
                </div>
                <div className="flex justify-between">
                  <span>TVA (20%)</span>
                  <span className="font-semibold">{formatCurrency(totals.tva)}</span>
                </div>
                <div className="flex justify-between text-base font-bold">
                  <span>Total TTC</span>
                  <span>{formatCurrency(totals.totalTTC)}</span>
                </div>
              </div>
              <Button className="w-full" onClick={handleSubmit} disabled={isSubmitting}>
                <ShoppingCart className="mr-2 h-4 w-4" />
                Valider l'achat
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Purchases;
