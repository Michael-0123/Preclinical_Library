import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

// Returns courses in the same shape your App.jsx already uses
// (materials[].fileId instead of file_id).
export function useCourses() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("courses")
      .select("*, materials(*)")
      .order("code");

    if (error) {
      setError(error.message);
    } else {
      setError(null);
      setCourses(
        data.map((c) => ({
          ...c,
          materials: (c.materials || []).map((m) => ({
            ...m,
            fileId: m.file_id,
          })),
        }))
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { courses, loading, error, reload: load };
}
