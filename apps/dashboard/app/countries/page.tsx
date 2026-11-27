"use client";
/* eslint-disable react-hooks/set-state-in-effect -- intentional refetch when project/range changes */

import { useEffect, useState } from "react";
import { getCountries, type CountryStats } from "@/lib/api";
import { getCountryName } from "@/lib/countries";
import { useProject } from "@/lib/project-context";
import CountryFlag from "@/components/CountryFlag";
import ReportHeader from "@/components/ReportHeader";
import { ErrorState, ReportLoading } from "@/components/ReportStates";
import ReportTable from "@/components/ReportTable";

export default function CountriesPage() {
  const { selectedTrackingId, filteredRange: range } = useProject();
  const [countries, setCountries] = useState<CountryStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!selectedTrackingId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getCountries(selectedTrackingId, range)
      .then((data) => {
        if (!cancelled) setCountries(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTrackingId, range, attempt]);

  if (!selectedTrackingId && !loading) {
    return (
      <div className="page-content space-y-7">
        <ReportHeader showFilters title="Countries" />
      </div>
    );
  }

  if (loading) {
    return <ReportLoading showFilters title="Countries" variant="table" />;
  }

  if (error) {
    return <ErrorState showFilters title="Countries" message={error} onRetry={() => setAttempt((count) => count + 1)} />;
  }

  return (
    <div className="page-content space-y-7">
      <ReportHeader showFilters title="Countries" />

      <ReportTable
        rows={countries}
        rowKey={(country) => country.country}
        csvFilename="countries"
        searchPlaceholder="Search countries…"
        emptyMessage="No country data for this date range. Try a wider range or check back after more visits."
        defaultSortKey="page_views"
        columns={[
          {
            key: "country",
            label: "Country",
            value: (country) => getCountryName(country.country),
            render: (country) => <CountryFlag code={country.country} />,
          },
          { key: "page_views", label: "Page Views", numeric: true, value: (country) => country.page_views },
          { key: "visitors", label: "Visitors", numeric: true, value: (country) => country.visitors },
          {
            key: "percentage",
            label: "Share",
            numeric: true,
            value: (country) => country.percentage,
            render: (country) => `${country.percentage.toFixed(1)}%`,
          },
        ]}
      />
    </div>
  );
}
