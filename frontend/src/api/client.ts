import axios from 'axios';

const API_BASE = import.meta.env.DEV ? 'http://localhost:8585' : '';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Types ──────────────────────────────────────────────
export interface Job {
  id: string;
  name: string;
  description: string | null;
  dbt_command: string;
  dbt_args: string | null;
  dbt_select: string | null;
  dbt_exclude: string | null;
  git_branch: string;
  git_auto_pull: boolean;
  cron_expression: string | null;
  cron_readable: string | null;
  is_active: boolean;
  run_tests_after: boolean;
  timeout_minutes: number;
  created_at: string;
  updated_at: string;
  env_vars: EnvVar[];
  last_execution_status: string | null;
  recent_executions?: { id: string; status: string; created_at: string; duration_secs: number | null }[];
  next_run_at: string | null;
}

export interface EnvVar {
  id: string;
  job_id: string;
  key: string;
  value: string;
  is_secret: boolean;
}

export interface Execution {
  id: string;
  job_id: string;
  job_name: string | null;
  status: string;
  trigger_type: string;
  git_branch: string | null;
  git_commit_sha: string | null;
  git_commit_msg: string | null;
  git_commit_author: string | null;
  started_at: string | null;
  finished_at: string | null;
  duration_secs: number | null;
  log_file_path: string | null;
  dbt_command_full: string | null;
  models_total: number | null;
  models_success: number | null;
  models_error: number | null;
  models_skipped: number | null;
  error_summary: string | null;
  dbt_version: string | null;
  created_at: string;
}

export interface ModelResult {
  id: string;
  execution_id: string;
  unique_id: string;
  model_name: string;
  resource_type: string;
  status: string;
  execution_time_secs: number | null;
  rows_affected: number | null;
  error_message: string | null;
}

export interface GitStatus {
  is_git_repo: boolean;
  remote_url: string | null;
  current_branch: string | null;
  last_commit: GitCommit | null;
  is_clean: boolean;
  ahead: number;
  behind: number;
  has_remote: boolean;
}

export interface GitCommit {
  sha: string;
  short_sha: string;
  message: string;
  author: string;
  date: string;
}

export interface SystemInfo {
  os_name: string;
  os_version: string;
  python_path: string;
  python_version: string;
  dbt_path: string | null;
  dbt_version: string | null;
  dbt_adapters: { name: string; version: string }[];
  git_path: string | null;
  git_version: string | null;
  project_dir: string | null;
  project_name: string | null;
  profiles_dir: string | null;
  ams_version: string;
  ams_data_dir: string;
}

export interface HealthStatus {
  status: string;
  version: string;
  uptime_seconds: number;
  db_connected: boolean;
  dbt_available: boolean;
  git_available: boolean;
}

// ─── API Functions ──────────────────────────────────────

// Jobs
export const fetchJobs = () => api.get<{ jobs: Job[]; total: number }>('/api/jobs').then(r => r.data);
export const fetchJob = (id: string) => api.get<Job>(`/api/jobs/${id}`).then(r => r.data);
export const createJob = (data: Partial<Job>) => api.post<Job>('/api/jobs', data).then(r => r.data);
export const updateJob = (id: string, data: Partial<Job>) => api.put<Job>(`/api/jobs/${id}`, data).then(r => r.data);
export const deleteJob = (id: string) => api.delete(`/api/jobs/${id}`);
export const duplicateJob = (id: string) => api.post<Job>(`/api/jobs/${id}/duplicate`).then(r => r.data);
export const triggerJob = (id: string, data?: { override_args?: string; full_refresh?: boolean }) =>
  api.post(`/api/jobs/${id}/trigger`, data || {}).then(r => r.data);
export const fetchUpcomingExecutions = () => api.get<{ runs: { job_id: string; job_name: string; run_at: string }[] }>('/api/jobs/upcoming').then(r => r.data);

// Executions
export const fetchExecutions = (params?: { page?: number; page_size?: number; status?: string; job_id?: string }) =>
  api.get<{ executions: Execution[]; total: number; page: number; page_size: number }>('/api/executions', { params }).then(r => r.data);
export const fetchExecution = (id: string) => api.get<Execution & { model_results: ModelResult[] }>(`/api/executions/${id}`).then(r => r.data);
export const fetchExecutionLog = (id: string) => api.get<{ execution_id: string; log: string }>(`/api/executions/${id}/log`).then(r => r.data);
export const cancelExecution = (id: string) => api.delete(`/api/executions/${id}/cancel`).then(r => r.data);

// Git
export const fetchGitStatus = () => api.get<GitStatus>('/api/git/status').then(r => r.data);
export const pullRepository = (branch?: string) => api.post('/api/git/pull', null, { params: { branch } }).then(r => r.data);
export const fetchBranches = () => api.get<{ branches: string[]; current: string }>('/api/git/branches').then(r => r.data);
export const fetchCommits = (count?: number) => api.get<{ commits: GitCommit[] }>('/api/git/commits', { params: { count } }).then(r => r.data);

// System
export const fetchHealth = () => api.get<HealthStatus>('/api/system/health').then(r => r.data);
export const fetchSystemInfo = () => api.get<SystemInfo>('/api/system/info').then(r => r.data);
export const fetchProfiles = () => api.get('/api/system/profiles').then(r => r.data);
export const fetchDbtProject = () => api.get('/api/system/dbt-project').then(r => r.data);

// Dashboard
export interface DailyStat {
  date: string;
  success: number;
  error: number;
  cancelled: number;
  total: number;
}

export interface TrendData {
  daily: DailyStat[];
  total_executions: number;
  total_success: number;
  total_error: number;
  avg_duration_secs: number;
}

export interface DashboardStats {
  active_jobs: number;
  total_jobs: number;
  executions_24h: number;
  executions_7d: number;
  success_rate_24h: number;
  success_rate_7d: number;
  errors_24h: number;
  running_now: number;
  avg_duration_7d: number;
  longest_run_7d: number;
  trend: TrendData;
}

export interface DbtDocsStatus {
  generated: boolean;
  last_generated: string | null;
  docs_path: string | null;
}

export const fetchDashboardStats = () =>
  api.get<DashboardStats>('/api/dashboard/stats').then(r => r.data);

// dbt Docs
export const fetchDbtDocsStatus = () =>
  api.get<DbtDocsStatus>('/api/dbt-docs/status').then(r => r.data);
export const generateDbtDocs = () =>
  api.post<{ success: boolean; message: string }>('/api/dbt-docs/generate').then(r => r.data);
export const getDbtDocsUrl = () =>
  `${import.meta.env.DEV ? 'http://localhost:8585' : ''}/api/dbt-docs/serve`;

// WebSocket helpers
export const getWsBaseUrl = () => {
  const base = import.meta.env.DEV ? 'ws://localhost:8585' : `ws://${window.location.host}`;
  return base;
};

// Lineage / DAG
export interface DagNode {
  id: string;
  name: string;
  resource_type: string;
  package_name: string;
  schema_name: string;
  materialization: string;
  path: string;
  description: string;
  tags: string[];
  raw_code: string;
  compiled_code: string;
  depends_on_count: number;
  depended_by_count: number;
}

export interface DagEdge {
  source: string;
  target: string;
}

export interface DagMetadata {
  total_nodes: number;
  total_edges: number;
  generated_at: string | null;
  dbt_version: string | null;
  project_name: string | null;
}

export interface DagResponse {
  nodes: DagNode[];
  edges: DagEdge[];
  metadata: DagMetadata;
}

export const fetchDag = () =>
  api.get<DagResponse>('/api/lineage/dag').then(r => r.data);
export const parseDbtProject = () =>
  api.post<{ success: boolean; message: string }>('/api/lineage/parse').then(r => r.data);

export interface LineageView {
  id: string;
  name: string;
  state_json: string;
}

export const fetchLineageViews = () =>
  api.get<LineageView[]>('/api/lineage/views').then(r => r.data);

export const createLineageView = (name: string, state_json: string) =>
  api.post<LineageView>('/api/lineage/views', { name, state_json }).then(r => r.data);

export const deleteLineageView = (id: string) =>
  api.delete(`/api/lineage/views/${id}`).then(r => r.data);

// ─── Catalog ────────────────────────────────────────────

export interface CatalogColumn {
  name: string;
  description: string;
  data_type: string;
  tests: string[];
}

export interface CatalogModel {
  unique_id: string;
  name: string;
  resource_type: string;
  package_name: string;
  schema_name: string;
  database: string;
  materialization: string;
  path: string;
  description: string;
  tags: string[];
  columns: CatalogColumn[];
  test_count: number;
  depends_on_count: number;
  depended_by_count: number;
  raw_code: string;
  compiled_code: string;
  owner: string;
}

export interface CatalogListResponse {
  models: CatalogModel[];
  total: number;
  total_models: number;
  models_with_tests: number;
  models_with_descriptions: number;
  total_columns: number;
  documented_columns: number;
}

export interface TestItem {
  unique_id: string;
  name: string;
  test_type: string;
  model_unique_id: string;
  model_name: string;
  column_name: string;
  severity: string;
  tags: string[];
  last_status: string;
  last_execution_time: number | null;
}

export interface QualitySummary {
  total_models: number;
  models_with_tests: number;
  test_coverage_pct: number;
  total_tests: number;
  tests_passing: number;
  tests_failing: number;
  tests_warning: number;
  models_with_descriptions: number;
  doc_coverage_pct: number;
  total_columns: number;
  documented_columns: number;
  column_doc_pct: number;
  untested_models: string[];
  tests: TestItem[];
}

export interface PerformancePoint {
  execution_id: string;
  execution_time_secs: number;
  status: string;
  date: string;
  rows_affected: number | null;
}

export interface PerformanceResponse {
  unique_id: string;
  model_name: string;
  points: PerformancePoint[];
  avg_time: number;
  max_time: number;
  min_time: number;
  total_runs: number;
}

export interface SlowestModel {
  unique_id: string;
  model_name: string;
  avg_time: number;
  max_time: number;
  total_runs: number;
}

export interface ExecutionStatusItem {
  unique_id: string;
  status: string;
  execution_time_secs: number | null;
}

export interface FreshnessResult {
  unique_id: string;
  source_name: string;
  table_name: string;
  status: string;
  max_loaded_at: string | null;
  snapshotted_at: string | null;
  age_seconds: number | null;
  criteria_warn_after: string | null;
  criteria_error_after: string | null;
}

export interface FreshnessResponse {
  success: boolean;
  checked_at: string;
  total: number;
  fresh: number;
  warning: number;
  error: number;
  not_configured: boolean;
  message: string;
  results: FreshnessResult[];
}

export interface CalendarDay {
  date: string;
  total: number;
  success: number;
  errors: number;
}

export const fetchCatalogModels = (params?: { resource_type?: string; search?: string; tag?: string; has_tests?: boolean }) =>
  api.get<CatalogListResponse>('/api/catalog/models', { params }).then(r => r.data);

export const fetchQualitySummary = () =>
  api.get<QualitySummary>('/api/catalog/quality').then(r => r.data);

export const fetchModelPerformance = (uniqueId: string, limit?: number) =>
  api.get<PerformanceResponse>(`/api/catalog/models/${encodeURIComponent(uniqueId)}/performance`, { params: { limit } }).then(r => r.data);

export const fetchSlowestModels = (limit?: number) =>
  api.get<SlowestModel[]>('/api/catalog/performance/slowest', { params: { limit } }).then(r => r.data);

export const fetchExecutionStatusOverlay = () =>
  api.get<ExecutionStatusItem[]>('/api/catalog/execution-status').then(r => r.data);

export const fetchCalendarHeatmap = (days?: number) =>
  api.get<{ days: CalendarDay[] }>('/api/catalog/calendar-heatmap', { params: { days } }).then(r => r.data);

export const checkSourceFreshness = () =>
  api.post<FreshnessResponse>('/api/freshness/check').then(r => r.data);

export const fetchFreshnessStatus = () =>
  api.get<FreshnessResponse>('/api/freshness/status').then(r => r.data);

// ─── Setup / Onboarding ─────────────────────────────────────────

export interface SetupStatus {
  is_configured: boolean;
  project_dir: string | null;
  dbt_installed: boolean;
  dbt_version: string | null;
  adapters: string[];
  git_installed: boolean;
}

export const fetchSetupStatus = () =>
  api.get<SetupStatus>('/api/setup/status').then(r => r.data);

export const installAdapter = (adapter_name: string) =>
  api.post<{success: boolean, message: string}>('/api/setup/install-adapter', { adapter_name }).then(r => r.data);

export const setupBigQuery = (formData: FormData) =>
  api.post<{success: boolean, message: string, keyfile_path: string, profiles_path: string}>('/api/setup/credentials/bigquery', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }).then(r => r.data);

export const setupGit = (data: { is_new_project: boolean, url?: string, token?: string, project_name?: string }) =>
  api.post<{success: boolean, message: string, path: string}>('/api/setup/git', data).then(r => r.data);

export default api;
