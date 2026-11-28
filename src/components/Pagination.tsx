interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(total, page * pageSize);

  return (
    <div className="pagination">
      <span className="pagination__info">
        共 {total} 条 · 当前显示 {rangeStart}-{rangeEnd} 条
      </span>
      <div className="pagination__controls">
        <button
          type="button"
          className="button button--ghost button--sm"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
        >
          上一页
        </button>
        <span className="pagination__page">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          className="button button--ghost button--sm"
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
        >
          下一页
        </button>
      </div>
    </div>
  );
}