import BrandLogo from "./BrandLogo";
import { SkeletonCard } from "./ui/Skeleton";

const PageLoader = () => (
  <div className="min-h-screen bg-[#f4f6fa] p-6 sm:p-8 dark:bg-[#080b12]">
    <div className="mx-auto max-w-6xl">
      <div className="mb-8 flex items-center gap-3">
        <BrandLogo subtitle="Loading workspace…" />
      </div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  </div>
);

export default PageLoader;
