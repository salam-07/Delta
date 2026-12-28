import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { useAdminStore } from "../../store/useAdminStore";
import { useMarketStore } from "../../store/useMarketStore";
import AdminDevTable from "../../components/admin/AdminDevTable";
import AdminLayout from "../../layouts/AdminLayout";
import DevelopmentEditor from "../../components/admin/DevelopmentEditor";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";

const AdminDevelopments = () => {
    const { deleteDev, postDev, deletingDevId } = useAdminStore();

    const { endedAt, fetchAllDevsAsAdmin, devs, isDevsLoading, fetchAllStocks } = useMarketStore();

    // `null` means no form is open. Holding create and edit in one value makes
    // it impossible to have both on screen at once.
    const [form, setForm] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);

    useEffect(() => {
        fetchAllDevsAsAdmin();
        fetchAllStocks();
    }, [fetchAllDevsAsAdmin, fetchAllStocks]);

    return (
        <AdminLayout
            title="Developments"
            actions={!endedAt &&
                <Button
                    variant={form ? "ghost" : "primary"}
                    size="sm"
                    onClick={() => setForm(form ? null : {})}
                >
                    {form ? (
                        <X className="size-3 shrink-0" aria-hidden="true" />
                    ) : (
                        <Plus className="size-3 shrink-0" aria-hidden="true" />
                    )}
                    {form ? "Close" : "Draft a development"}
                </Button>
            }
        >
            <div className="space-y-6">
                {!endedAt && form && <DevelopmentEditor key={form._id ?? "new"} development={form} onClose={() => setForm(null)} />}

                <AdminDevTable
                    devs={devs}
                    isLoading={isDevsLoading}
                    onRefresh={fetchAllDevsAsAdmin}
                    onToggleStatus={endedAt ? null : (dev) => postDev(dev._id, { status: !dev.posted })}
                    onEdit={endedAt ? null : setForm}
                    onDelete={endedAt ? null : setPendingDelete}
                    title="All developments"
                    emptyAction={!endedAt &&
                        <Button variant="primary" onClick={() => setForm({})}>
                            Draft a development
                        </Button>
                    }
                />
            </div>

            <ConfirmDialog
                open={!endedAt && Boolean(pendingDelete)}
                title="Delete this development?"
                description={
                    pendingDelete
                        ? `“${pendingDelete.title || "Untitled development"}” is removed permanently, along with the price targets it carries.${pendingDelete.posted ? " It is currently published, so participants will lose access to it; any ongoing moves from this development will stop." : ""}`
                        : undefined
                }
                loading={deletingDevId === pendingDelete?._id}
                onConfirm={async () => {
                    const id = pendingDelete._id;
                    setPendingDelete(null);
                    if (form?._id === id) setForm(null);
                    await deleteDev(id);
                }}
                onCancel={() => setPendingDelete(null)}
            />
        </AdminLayout>
    );
};

export default AdminDevelopments;
