import { useQuery } from "@tanstack/react-query";
import {
    createColumnHelper,
    useReactTable,
    getCoreRowModel,
    flexRender,
} from "@tanstack/react-table";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@weavdash/ui/button";

interface Lead {
    id: string;
    name: string;
    value: number;
}

const columnHelper = createColumnHelper<Lead>();

const columns = [
    columnHelper.accessor("name", { header: "Name" }),
    columnHelper.accessor("value", {
        header: "Value",
        cell: (info) => `$${info.getValue().toLocaleString()}`,
    }),
];

const searchSchema = z.object({
    query: z.string().min(1, "Search query is required"),
});

type SearchForm = z.infer<typeof searchSchema>;

export function IndexPage() {
    const { data: leads = [], isLoading } = useQuery<Lead[]>({
        queryKey: ["leads"],
        queryFn: () =>
            Promise.resolve([
                { id: "1", name: "Acme Corp", value: 25000 },
                { id: "2", name: "Beta Inc", value: 12000 },
                { id: "3", name: "Gamma LLC", value: 8000 },
            ]),
    });

    const table = useReactTable({
        data: leads,
        columns,
        getCoreRowModel: getCoreRowModel(),
    });

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<SearchForm>({
        resolver: zodResolver(searchSchema),
    });

    const onSearch = (_data: SearchForm) => {
        // no-op for spike
    };

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold">WeavDash — Spike S4</h1>
            <p className="text-muted-foreground">
                Dependency compatibility check: React 19.3.1, Next.js 16.5.1,
                Vite 8.3.8, TypeScript 6.0.3, TanStack Suite, Tailwind 4.3,
                Zod 4, dnd-kit core 6.
            </p>

            {/* React Hook Form + Zod */}
            <section>
                <h2 className="text-lg font-semibold mb-2">Search Form (RHF + Zod 4)</h2>
                <form
                    onSubmit={handleSubmit(onSearch)}
                    className="flex gap-2 items-start"
                    data-testid="search-form"
                >
                    <div>
                        <input
                            {...register("query")}
                            placeholder="Search leads…"
                            className="border rounded px-3 py-1"
                            data-testid="search-input"
                        />
                        {errors.query && (
                            <p className="text-destructive text-sm mt-1" role="alert">
                                {errors.query.message}
                            </p>
                        )}
                    </div>
                    <Button type="submit" size="sm">
                        Search
                    </Button>
                </form>
            </section>

            {/* TanStack Table 8.21 */}
            <section>
                <h2 className="text-lg font-semibold mb-2">Leads (TanStack Table 8.21)</h2>
                {isLoading ? (
                    <p>Loading…</p>
                ) : (
                    <table className="w-full border-collapse border" data-testid="leads-table">
                        <thead>
                            {table.getHeaderGroups().map((hg) => (
                                <tr key={hg.id}>
                                    {hg.headers.map((h) => (
                                        <th
                                            key={h.id}
                                            className="border px-3 py-2 text-left"
                                        >
                                            {h.isPlaceholder
                                                ? null
                                                : flexRender(
                                                      h.column.columnDef.header,
                                                      h.getContext(),
                                                  )}
                                        </th>
                                    ))}
                                </tr>
                            ))}
                        </thead>
                        <tbody>
                            {table.getRowModel().rows.map((row) => (
                                <tr key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <td
                                            key={cell.id}
                                            className="border px-3 py-2"
                                        >
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext(),
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </section>
        </div>
    );
}
