
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAdmin } from "@/store/admin";
import { formatMoney, PageHeader } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { CustomDesignOption } from "@/types";

export function CustomDesignPage() {
  const { customDesignOptions, setCustomDesignOptions } = useAdmin();
  const [draft, setDraft] = useState<CustomDesignOption[]>(customDesignOptions);

  // When DB data arrives into the store, refresh the form
  useEffect(() => {
    setDraft(customDesignOptions);
  }, [customDesignOptions]);

  const update = (id: string, changes: Partial<CustomDesignOption>) =>
    setDraft((current) =>
      current.map((option) =>
        option.id === id ? { ...option, ...changes } : option,
      ),
    );

  const save = () => {
    setCustomDesignOptions(draft);
    toast.success("Custom design options saved");
  };

  return (
    <>
      <PageHeader
        title="Custom Your Design"
        description="Manage print options shown on the storefront. Prices are stored in the database."
        action={<Button onClick={save}>Save changes</Button>}
      />

      {draft.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No custom design options found. Seed them in the database or check the API.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {draft.map((option) => (
            <Card key={option.id} className="admin-panel">
              <CardContent className="space-y-4 p-5">
                <div>
                  <p className="text-xs font-semibold text-admin-blue">PRINT OPTION</p>
                  <h2 className="mt-1 text-lg font-semibold">{option.name}</h2>
                </div>
                <label className="block space-y-1 text-xs">
                  Price (₹)
                  <Input
                    type="number"
                    min={0}
                    value={option.price}
                    onChange={(event) =>
                      update(option.id, { price: Number(event.target.value) })
                    }
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  Description
                  <textarea
                    value={option.description}
                    onChange={(event) =>
                      update(option.id, { description: event.target.value })
                    }
                    className="min-h-24 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  />
                </label>
                <p className="text-xs text-muted-foreground">
                  Current price: {formatMoney(option.price)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}