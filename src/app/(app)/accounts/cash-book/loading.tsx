import { ListSkeleton } from "@/components/accounts/ListSkeleton";

export default function Loading() {
  return <ListSkeleton stats={4} cols={8} />;
}
