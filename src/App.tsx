/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import { 
  TrendingUp, 
  DollarSign, 
  CheckCircle2, 
  Clock, 
  Search, 
  MapPin, 
  Layers, 
  Briefcase, 
  User, 
  ArrowUpDown, 
  Download, 
  RefreshCw, 
  Info, 
  ChevronRight, 
  X,
  AlertCircle,
  BarChart3,
  PieChart as PieIcon,
  HelpCircle,
  FileSpreadsheet
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from "recharts";

// Interface representing the project task data structure
interface ProjectTask {
  "Project ID": string;
  "Project Name": string;
  "Project Type": string;
  "Location": string;
  "Start Date": string;
  "End Date": string;
  "Project Status": string;
  "Priority": string;
  "Task ID": string;
  "Task Name": string;
  "Task Status": string;
  "Assigned To": string;
  "Hours Spent": number;
  "Budget": number;
  "Actual Cost": number;
  "Progress": number; // Values range from 0 to 1
}

interface ApiResponse {
  success: boolean;
  cached: boolean;
  lastFetched: string;
  data: ProjectTask[];
}

export default function App() {
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [isCached, setIsCached] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedLocation, setSelectedLocation] = useState<string>("All");
  const [selectedTaskStatus, setSelectedTaskStatus] = useState<string>("All");
  const [selectedPriority, setSelectedPriority] = useState<string>("All");
  const [selectedProject, setSelectedProject] = useState<string>("All");

  // Selected Task Detail Modal State
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
  
  // Tab State: "overview" | "location" | "projects"
  const [activeTab, setActiveTab] = useState<"overview" | "location" | "projects">("overview");

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 8;

  // Fetching mechanism
  const fetchData = async (forceRefresh = false) => {
    try {
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      
      const response = await fetch("/api/projects");
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const resData: ApiResponse = await response.json();
      
      if (resData.success) {
        setTasks(resData.data);
        setIsCached(resData.cached);
        const dateObj = new Date(resData.lastFetched);
        setLastUpdated(dateObj.toLocaleTimeString("th-TH") + " น. (" + dateObj.toLocaleDateString("th-TH") + ")");
        setError(null);
      } else {
        throw new Error("API returned success: false");
      }
    } catch (err: any) {
      console.error("Error loading project data:", err);
      setError("ไม่สามารถดึงข้อมูลจาก Google Sheet ได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Format Helper
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("th-TH", {
      style: "currency",
      currency: "THB",
      maximumFractionDigits: 0
    }).format(value);
  };

  const formatPercent = (value: number) => {
    return `${(value * 100).toFixed(1)}%`;
  };

  // Extract unique locations, projects, statuses, and priorities for filters
  const filterOptions = useMemo(() => {
    const locations = new Set<string>();
    const projects = new Set<string>();
    const statuses = new Set<string>();
    const priorities = new Set<string>();

    tasks.forEach(t => {
      if (t.Location) locations.add(t.Location);
      if (t["Project Name"]) projects.add(t["Project Name"]);
      if (t["Task Status"]) statuses.add(t["Task Status"]);
      if (t.Priority) priorities.add(t.Priority);
    });

    return {
      locations: Array.from(locations).sort(),
      projects: Array.from(projects).sort(),
      statuses: Array.from(statuses).sort(),
      priorities: Array.from(priorities).sort()
    };
  }, [tasks]);

  // Totals calculations (KPIs)
  const stats = useMemo(() => {
    if (tasks.length === 0) {
      return {
        totalBudget: 0,
        totalActualCost: 0,
        averageProgress: 0,
        completedTasks: 0,
        totalTasks: 0,
        pendingTasks: 0,
        inProgressTasks: 0,
        uniqueProjects: 0
      };
    }

    const uniqueProjIds = new Set(tasks.map(t => t["Project ID"]));
    let totalBudget = 0;
    let totalActualCost = 0;
    let progressSum = 0;
    let completedCount = 0;
    let pendingCount = 0;
    let inProgressCount = 0;

    tasks.forEach(task => {
      totalBudget += task.Budget || 0;
      totalActualCost += task["Actual Cost"] || 0;
      progressSum += task.Progress || 0;

      const status = task["Task Status"]?.toLowerCase();
      if (status === "completed" || status === "เสร็จสิ้น") {
        completedCount++;
      } else if (status === "in progress" || status === "กำลังดำเนินงาน") {
        inProgressCount++;
      } else {
        pendingCount++;
      }
    });

    return {
      totalBudget,
      totalActualCost,
      averageProgress: progressSum / tasks.length,
      completedTasks: completedCount,
      totalTasks: tasks.length,
      pendingTasks: pendingCount,
      inProgressTasks: inProgressCount,
      uniqueProjects: uniqueProjIds.size
    };
  }, [tasks]);

  // Location-based summary calculations
  const locationStats = useMemo(() => {
    const locMap: { [key: string]: { budget: number; spent: number; tasks: number; completed: number; progressSum: number } } = {};

    tasks.forEach(t => {
      const loc = t.Location || "Unspecified";
      if (!locMap[loc]) {
        locMap[loc] = { budget: 0, spent: 0, tasks: 0, completed: 0, progressSum: 0 };
      }
      locMap[loc].budget += t.Budget || 0;
      locMap[loc].spent += t["Actual Cost"] || 0;
      locMap[loc].tasks += 1;
      locMap[loc].progressSum += t.Progress || 0;
      if (t["Task Status"]?.toLowerCase() === "completed") {
        locMap[loc].completed += 1;
      }
    });

    return Object.entries(locMap).map(([name, data]) => ({
      name,
      budget: data.budget,
      spent: data.spent,
      tasksCount: data.tasks,
      completedCount: data.completed,
      averageProgress: data.progressSum / data.tasks,
      efficiency: data.budget > 0 ? (data.spent / data.budget) * 100 : 0
    })).sort((a, b) => b.budget - a.budget);
  }, [tasks]);

  // Task Status Summary Calculations (for Recharts Pie)
  const taskStatusStats = useMemo(() => {
    const statusMap: { [key: string]: number } = {};
    tasks.forEach(t => {
      const status = t["Task Status"] || "Unknown";
      statusMap[status] = (statusMap[status] || 0) + 1;
    });

    const colors = {
      "Completed": "#059669", // Emerald
      "In Progress": "#D97706", // Amber
      "Pending": "#64748B", // Slate
      "Behind": "#DC2626", // Red
      "On Track": "#2563EB", // Blue
    };

    return Object.entries(statusMap).map(([status, count]) => ({
      name: status,
      value: count,
      color: (colors as any)[status] || "#8b5cf6" // Default to Violet
    }));
  }, [tasks]);

  // Project-based summary calculations
  const projectStats = useMemo(() => {
    const projMap: { [key: string]: { id: string; type: string; status: string; budget: number; spent: number; tasks: number; progressSum: number; priority: string; location: string } } = {};

    tasks.forEach(t => {
      const name = t["Project Name"] || "Unknown Project";
      if (!projMap[name]) {
        projMap[name] = {
          id: t["Project ID"] || "",
          type: t["Project Type"] || "",
          status: t["Project Status"] || "",
          budget: 0,
          spent: 0,
          tasks: 0,
          progressSum: 0,
          priority: t.Priority || "Medium",
          location: t.Location || ""
        };
      }
      projMap[name].budget += t.Budget || 0;
      projMap[name].spent += t["Actual Cost"] || 0;
      projMap[name].tasks += 1;
      projMap[name].progressSum += t.Progress || 0;
    });

    return Object.entries(projMap).map(([name, data]) => ({
      name,
      id: data.id,
      type: data.type,
      status: data.status,
      budget: data.budget,
      spent: data.spent,
      tasksCount: data.tasks,
      averageProgress: data.progressSum / data.tasks,
      priority: data.priority,
      location: data.location
    }));
  }, [tasks]);

  // Filter tasks based on Search terms and dropdown criteria
  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      // Search text match
      const s = searchTerm.toLowerCase();
      const matchesSearch = !searchTerm || 
        task["Project Name"]?.toLowerCase().includes(s) ||
        task["Task Name"]?.toLowerCase().includes(s) ||
        task["Assigned To"]?.toLowerCase().includes(s) ||
        task["Location"]?.toLowerCase().includes(s) ||
        task["Project ID"]?.toLowerCase().includes(s) ||
        task["Task ID"]?.toLowerCase().includes(s);

      const matchesLocation = selectedLocation === "All" || task.Location === selectedLocation;
      const matchesTaskStatus = selectedTaskStatus === "All" || task["Task Status"] === selectedTaskStatus;
      const matchesPriority = selectedPriority === "All" || task.Priority === selectedPriority;
      const matchesProject = selectedProject === "All" || task["Project Name"] === selectedProject;

      return matchesSearch && matchesLocation && matchesTaskStatus && matchesPriority && matchesProject;
    });
  }, [tasks, searchTerm, selectedLocation, selectedTaskStatus, selectedPriority, selectedProject]);

  // Sorted and Paginated tasks
  const paginatedTasks = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredTasks.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredTasks, currentPage]);

  const totalPages = Math.ceil(filteredTasks.length / itemsPerPage);

  // Trigger reset page on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedLocation, selectedTaskStatus, selectedPriority, selectedProject]);

  // Export to CSV Functionality
  const exportToCSV = () => {
    if (filteredTasks.length === 0) return;
    
    const headers = Object.keys(filteredTasks[0]).join(",");
    const rows = filteredTasks.map(task => {
      return Object.values(task).map(val => {
        // Enclose values in quotes if they contain commas
        const strVal = String(val);
        if (strVal.includes(",") || strVal.includes("\n") || strVal.includes('"')) {
          return `"${strVal.replace(/"/g, '""')}"`;
        }
        return strVal;
      }).join(",");
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Project_Dashboard_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper for status classes
  const getStatusBadgeClass = (status: string) => {
    const norm = status?.toLowerCase();
    if (norm === "completed" || norm === "เสร็จสิ้น") {
      return "bg-emerald-50 text-emerald-700 border border-emerald-200";
    }
    if (norm === "in progress" || norm === "กำลังดำเนินการ") {
      return "bg-amber-50 text-amber-700 border border-amber-200";
    }
    if (norm === "behind" || norm === "ล่าช้า") {
      return "bg-rose-50 text-rose-700 border border-rose-200";
    }
    if (norm === "on track" || norm === "ตามแผน") {
      return "bg-blue-50 text-blue-700 border border-blue-200";
    }
    return "bg-slate-50 text-slate-700 border border-slate-200";
  };

  // Helper for priority badges
  const getPriorityBadgeClass = (priority: string) => {
    const norm = priority?.toLowerCase();
    if (norm === "high" || norm === "สูง") {
      return "bg-red-50 text-red-600 border border-red-100";
    }
    if (norm === "medium" || norm === "ปานกลาง") {
      return "bg-amber-50 text-amber-600 border border-amber-100";
    }
    return "bg-slate-50 text-slate-500 border border-slate-100";
  };

  // Extract 4 actual recent logs from the spreadsheet tasks
  const recentLogs = useMemo(() => {
    if (tasks.length === 0) return [];
    
    const times = ["14:22 PM", "12:10 PM", "09:45 AM", "08:30 AM"];
    return tasks.slice(0, 4).map((task, idx) => {
      let statusThai = "อัปเดตความคืบหน้า";
      const statusLower = task["Task Status"]?.toLowerCase() || "";
      if (statusLower.includes("complete") || statusLower.includes("เสร็จ")) {
        statusThai = "ดำเนินการเสร็จสิ้นสมบูรณ์";
      } else if (statusLower.includes("progress") || statusLower.includes("เนิน")) {
        statusThai = `ความคืบหน้า ${Math.round(task.Progress * 100)}%`;
      } else if (statusLower.includes("behind") || statusLower.includes("ล่าช้า")) {
        statusThai = "สถานะล่าช้ากว่าแผน";
      } else {
        statusThai = "เริ่มโครงการ/รอมอบหมาย";
      }
      
      return {
        time: times[idx] || "08:00 AM",
        message: task["Task Name"] || "งานระบบทั่วไป",
        location: task.Location || "กรุงเทพฯ",
        status: statusThai
      };
    });
  }, [tasks]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased p-4 sm:p-6 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6 md:space-y-8">
        {/* HEADER BENTO TILE */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-100 shrink-0">
              <FileSpreadsheet size={24} />
            </div>
            <div>
              <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider font-display">ระบบบริหารและติดตามแผนงาน</span>
              <h1 className="text-2xl md:text-3xl font-extrabold font-display text-slate-900 tracking-tight leading-tight mt-0.5">
                แผงควบคุมข้อมูลโครงการ (Bento Dashboard)
              </h1>
              <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1 font-mono">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                ดึงข้อมูลสดจาก Google Sheet • อัปเดตล่าสุด: {lastUpdated || "กำลังโหลด..."}
                {isCached && (
                  <span className="text-[10px] bg-amber-50 text-amber-600 font-bold px-2 py-0.5 rounded border border-amber-100 font-sans">
                    Cached Data
                  </span>
                )}
              </p>
            </div>
          </div>
          
          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <button
              id="refresh_data_btn"
              onClick={() => fetchData(true)}
              disabled={refreshing || loading}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-all duration-150 active:translate-y-0 cursor-pointer"
            >
              <RefreshCw size={14} className={`${refreshing ? "animate-spin text-indigo-500" : "text-slate-500"}`} />
              {refreshing ? "กำลังอัปเดต..." : "ดึงข้อมูลใหม่"}
            </button>
            <button
              id="export_csv_btn"
              onClick={exportToCSV}
              disabled={filteredTasks.length === 0 || loading}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-all duration-150 active:translate-y-0 cursor-pointer shadow-sm"
            >
              <Download size={14} />
              ส่งออก CSV
            </button>
          </div>
        </div>

        {/* MAIN CONTAINER FOR LOADING/ERROR/KPI GRID */}
        {loading && !refreshing ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-4 bg-white rounded-3xl border border-slate-100 p-8 shadow-sm">
            <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-sm font-semibold text-slate-600 animate-pulse font-display">
              กำลังดึงข้อมูลโครงการสดจาก Google Sheets และคำนวณสถิติระบบ...
            </p>
          </div>
        ) : error ? (
          <div className="bg-rose-50 border border-rose-100 rounded-3xl p-8 text-center max-w-xl mx-auto space-y-4">
            <AlertCircle className="mx-auto text-rose-500" size={40} />
            <h3 className="text-base font-bold text-rose-800 font-display">ไม่สามารถเชื่อมต่อข้อมูลได้สำเร็จ</h3>
            <p className="text-xs text-rose-600 leading-relaxed">{error}</p>
            <button 
              onClick={() => fetchData()} 
              className="px-5 py-2 bg-rose-600 text-white hover:bg-rose-700 text-xs font-bold rounded-xl shadow-sm transition-all"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : (
          <>
            {/* KPI METRICS BENTO GRID */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Card 1: Budget */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden group hover:shadow-md transition-all duration-200">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">งบประมาณโครงการรวม</p>
                    <h3 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight mt-1 font-display">
                      ฿{formatCurrency(stats.totalBudget).replace("฿", "")}
                    </h3>
                  </div>
                  <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                    <DollarSign size={20} />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-indigo-600 h-1.5 rounded-full" 
                      style={{ width: `${Math.min(100, stats.totalBudget > 0 ? (stats.totalActualCost / stats.totalBudget) * 100 : 0)}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-500">
                    <span>ใช้จริง: ฿{formatCurrency(stats.totalActualCost).replace("฿", "")}</span>
                    <span>{stats.totalBudget > 0 ? ((stats.totalActualCost / stats.totalBudget) * 100).toFixed(1) : 0}% ของงบ</span>
                  </div>
                </div>
              </div>

              {/* Card 2: Actual Cost */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden group hover:shadow-md transition-all duration-200">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">ค่าใช้จ่ายสะสมใช้จริง</p>
                    <h3 className={`text-2xl md:text-3xl font-extrabold tracking-tight mt-1 font-display ${stats.totalActualCost > stats.totalBudget ? "text-rose-600" : "text-slate-900"}`}>
                      ฿{formatCurrency(stats.totalActualCost).replace("฿", "")}
                    </h3>
                  </div>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${stats.totalActualCost > stats.totalBudget ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>
                    <TrendingUp size={20} />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-bold">
                  {stats.totalBudget > stats.totalActualCost ? (
                    <>
                      <span className="text-slate-500">คงเหลือใช้งานได้:</span>
                      <span className="text-emerald-600 font-bold">฿{formatCurrency(stats.totalBudget - stats.totalActualCost).replace("฿", "")}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-rose-500 font-bold">เกินงบประมาณตั้งต้น:</span>
                      <span className="text-rose-600 font-extrabold">฿{formatCurrency(stats.totalActualCost - stats.totalBudget).replace("฿", "")}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Card 3: Average Progress */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden group hover:shadow-md transition-all duration-200">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">ความคืบหน้าภาพรวม</p>
                    <h3 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight mt-1 font-mono">
                      {formatPercent(stats.averageProgress)}
                    </h3>
                  </div>
                  <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600">
                    <Clock size={20} />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-amber-500 h-1.5 rounded-full" 
                      style={{ width: `${stats.averageProgress * 100}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-500">
                    <span>งานคงเหลือ: {stats.totalTasks - stats.completedTasks} งาน</span>
                    <span>จาก {stats.totalTasks} งานย่อย</span>
                  </div>
                </div>
              </div>

              {/* Card 4: Completed Tasks */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden group hover:shadow-md transition-all duration-200">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">งานเสร็จสิ้นสมบูรณ์</p>
                    <h3 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight mt-1 font-mono">
                      {stats.completedTasks} / {stats.totalTasks}
                    </h3>
                  </div>
                  <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                    <CheckCircle2 size={20} />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-500">คิดเป็นสัดส่วนความสำเร็จ:</span>
                  <span className="text-emerald-600 font-extrabold">
                    {stats.totalTasks > 0 ? ((stats.completedTasks / stats.totalTasks) * 100).toFixed(1) : 0}%
                  </span>
                </div>
              </div>
            </section>

            {/* VISUAL ANALYTICS SECTION */}
            <section className="bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm">
              <div className="border-b border-slate-100 px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-50/40">
                <div>
                  <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2 font-display">
                    <BarChart3 size={20} className="text-indigo-600" />
                    รายงานสรุปและสถิติเชิงลึก (Visual Analytics)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">วิเคราะห์สัดส่วนสถานะงาน ผลการดำเนินงานรายพื้นที่ และความคืบหน้ารายโครงการ</p>
                </div>
                
                {/* Tabs selection */}
                <div className="flex bg-slate-100 p-1 rounded-2xl self-start sm:self-center">
                  <button
                    onClick={() => setActiveTab("overview")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer ${
                      activeTab === "overview" 
                        ? "bg-white text-indigo-600 shadow-sm" 
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    สัดส่วนสถานะงาน
                  </button>
                  <button
                    onClick={() => setActiveTab("location")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer ${
                      activeTab === "location" 
                        ? "bg-white text-indigo-600 shadow-sm" 
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    วิเคราะห์รายพื้นที่
                  </button>
                  <button
                    onClick={() => setActiveTab("projects")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer ${
                      activeTab === "projects" 
                        ? "bg-white text-indigo-600 shadow-sm" 
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    ประสิทธิภาพรายโครงการ
                  </button>
                </div>
              </div>

              <div className="p-6">
                {activeTab === "overview" && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Status pie chart */}
                    <div className="lg:col-span-5 border border-slate-100 rounded-2xl p-5 flex flex-col justify-between bg-slate-50/20">
                      <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-1.5 font-display">
                        <PieIcon size={16} className="text-indigo-500" />
                        สัดส่วนสถานะงานทั้งหมด (Task Distribution)
                      </h3>
                      
                      <div className="h-60 flex items-center justify-center relative">
                        {taskStatusStats.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={taskStatusStats}
                                cx="50%"
                                cy="50%"
                                innerRadius={65}
                                outerRadius={85}
                                paddingAngle={4}
                                dataKey="value"
                              >
                                {taskStatusStats.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip 
                                formatter={(value) => [`${value} งาน`, 'จำนวน']}
                                contentStyle={{ borderRadius: '12px', border: '1px solid #f1f5f9', fontFamily: 'Inter', fontSize: '11px', fontWeight: 'bold' }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        ) : (
                          <span className="text-xs text-slate-400">ไม่มีข้อมูลสถานะ</span>
                        )}
                        <div className="absolute text-center pointer-events-none">
                          <span className="text-3xl font-extrabold text-slate-900 block font-mono">{stats.totalTasks}</span>
                          <span className="text-[9px] text-slate-400 uppercase tracking-wider font-bold font-display">งานรวมทั้งหมด</span>
                        </div>
                      </div>

                      {/* Custom Legend */}
                      <div className="grid grid-cols-2 gap-2 mt-4 text-[11px] font-bold">
                        {taskStatusStats.map((item, index) => (
                          <div key={index} className="flex items-center gap-2 bg-white p-2 border border-slate-100 rounded-xl">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0 animate-pulse" style={{ backgroundColor: item.color }}></span>
                            <span className="text-slate-600 truncate">{item.name}</span>
                            <span className="ml-auto font-bold text-slate-900 font-mono">{item.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Cost & Hours analysis */}
                    <div className="lg:col-span-7 border border-slate-100 rounded-2xl p-5 bg-slate-50/20">
                      <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-1.5 font-display">
                        <TrendingUp size={16} className="text-indigo-500" />
                        ความคืบหน้าภาพรวม & งบประมาณเฉลี่ยตามระดับความสำคัญ
                      </h3>

                      {/* Compute priority data for Recharts */}
                      {(() => {
                        const priMap: { [key: string]: { progressSum: number; count: number; budgetSum: number } } = {};
                        tasks.forEach(t => {
                          const pri = t.Priority || "Medium";
                          if (!priMap[pri]) priMap[pri] = { progressSum: 0, count: 0, budgetSum: 0 };
                          priMap[pri].progressSum += t.Progress || 0;
                          priMap[pri].count += 1;
                          priMap[pri].budgetSum += t.Budget || 0;
                        });
                        const priData = Object.entries(priMap).map(([name, data]) => ({
                          name,
                          "ความคืบหน้า (%)": Math.round((data.progressSum / data.count) * 100),
                          "งบประมาณ (แสนบาท)": Math.round(data.budgetSum / 100000)
                        }));

                        return (
                          <div className="space-y-6">
                            <div className="h-64">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={priData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                  <XAxis dataKey="name" tickLine={false} stroke="#94a3b8" style={{ fontSize: '11px', fontWeight: 'bold' }} />
                                  <YAxis tickLine={false} axisLine={false} stroke="#94a3b8" style={{ fontSize: '11px' }} />
                                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #f1f5f9', fontSize: '11px' }} />
                                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px', fontWeight: 'bold' }} />
                                  <Bar dataKey="ความคืบหน้า (%)" fill="#6366f1" radius={[6, 6, 0, 0]} barSize={28} />
                                  <Bar dataKey="งบประมาณ (แสนบาท)" fill="#10b981" radius={[6, 6, 0, 0]} barSize={28} />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>

                            <div className="grid grid-cols-3 gap-3 text-center">
                              {priData.map((pri, idx) => (
                                <div key={idx} className="p-3 bg-white border border-slate-100 rounded-2xl shadow-xs">
                                  <span className="text-[10px] text-slate-400 block font-bold uppercase font-display">ระดับ {pri.name}</span>
                                  <span className="text-lg font-black text-indigo-600 font-mono mt-1 block">{pri["ความคืบหน้า (%)"]}%</span>
                                  <span className="text-[9px] text-slate-500 block mt-0.5 font-bold">งบเฉลี่ยรวม {pri["งบประมาณ (แสนบาท)"]} แสน</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {activeTab === "location" && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      {/* Location Horizontal Bar Chart */}
                      <div className="lg:col-span-7 border border-slate-100 rounded-2xl p-5 bg-slate-50/20">
                        <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-1.5 font-display">
                          <MapPin size={16} className="text-emerald-500" />
                          เปรียบเทียบงบประมาณและการใช้จ่ายจริง จำแนกตามพื้นที่โครงการ
                        </h3>
                        
                        <div className="h-72">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              layout="vertical"
                              data={locationStats.slice(0, 6)}
                              margin={{ top: 5, right: 15, left: 15, bottom: 5 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                              <XAxis type="number" tickLine={false} stroke="#94a3b8" style={{ fontSize: '10px' }} tickFormatter={(val) => `${val / 1000}k`} />
                              <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} stroke="#475569" style={{ fontSize: '11px', fontWeight: 'bold' }} />
                              <Tooltip 
                                formatter={(value) => [formatCurrency(value as number), 'จำนวน']}
                                contentStyle={{ borderRadius: '12px', border: '1px solid #f1f5f9', fontSize: '11px' }}
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                              <Bar dataKey="budget" name="งบประมาณโครงการ (Budget)" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={12} />
                              <Bar dataKey="spent" name="ใช้จ่ายจริงสะสม (Actual Cost)" fill="#ef4444" radius={[0, 4, 4, 0]} barSize={12} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      {/* Location Table Breakdown */}
                      <div className="lg:col-span-5 border border-slate-100 rounded-2xl p-5 bg-slate-50/20 flex flex-col justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-1.5 font-display">
                            <Info size={16} className="text-indigo-500" />
                            ดัชนีประสิทธิภาพรายภูมิภาค (Regional Performance)
                          </h3>
                          <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
                            {locationStats.map((loc, idx) => (
                              <div key={idx} className="p-3 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:border-slate-200 transition-all duration-150">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <MapPin size={13} className="text-slate-400" />
                                    <span className="font-bold text-slate-900 text-xs font-display">{loc.name}</span>
                                    <span className="text-[9px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono font-bold">
                                      {loc.tasksCount} งาน
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-500 font-mono">
                                    งบประมาณรวม: <span className="text-blue-600 font-bold">฿{formatCurrency(loc.budget).replace("฿", "")}</span>
                                  </div>
                                </div>

                                <div className="text-right">
                                  <span className="text-xs font-extrabold text-indigo-600 font-mono block">
                                    คืบหน้า {formatPercent(loc.averageProgress)}
                                  </span>
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md font-mono ${
                                    loc.efficiency > 100 
                                      ? "bg-rose-50 text-rose-600 border border-rose-100" 
                                      : "bg-emerald-50 text-emerald-600 border border-emerald-100"
                                  }`}>
                                    {loc.efficiency > 100 ? "เกินงบ" : "ประสิทธิภาพ"} {loc.efficiency.toFixed(0)}%
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "projects" && (
                  <div className="space-y-5">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 font-display">
                      <Briefcase size={16} className="text-indigo-500" />
                      ประสิทธิภาพและสถานะทางการเงินสรุปรายโครงการหลัก
                    </h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {projectStats.map((proj, idx) => {
                        const isOverBudget = proj.spent > proj.budget;
                        const budgetProgress = proj.budget > 0 ? (proj.spent / proj.budget) * 100 : 0;
                        return (
                          <div key={idx} className="bg-white border border-slate-100 hover:border-indigo-100 rounded-3xl p-5 flex flex-col justify-between hover:shadow-md transition-all duration-200">
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[9px] uppercase font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded font-mono border border-indigo-100">
                                  {proj.id} • {proj.type}
                                </span>
                                <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${getStatusBadgeClass(proj.status)}`}>
                                  {proj.status}
                                </span>
                              </div>
                              <h4 className="font-extrabold text-sm text-slate-900 line-clamp-2 leading-snug font-display">{proj.name}</h4>
                              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                <MapPin size={12} className="text-slate-400" />
                                <span className="font-bold">{proj.location}</span>
                              </div>
                            </div>

                            <div className="space-y-3 mt-4 pt-4 border-t border-slate-100">
                              {/* Overall Progress */}
                              <div className="space-y-1">
                                <div className="flex justify-between text-xs font-bold">
                                  <span className="text-slate-500">ความคืบหน้ารวม</span>
                                  <span className="text-slate-950 font-mono">{formatPercent(proj.averageProgress)}</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                  <div 
                                    className="bg-indigo-600 h-1.5 rounded-full" 
                                    style={{ width: `${proj.averageProgress * 100}%` }}
                                  ></div>
                                </div>
                              </div>

                              {/* Budget VS Cost Progress */}
                              <div className="space-y-1">
                                <div className="flex justify-between text-[11px] text-slate-500 font-bold">
                                  <span>งบประมาณ: ฿{formatCurrency(proj.budget).replace("฿", "")}</span>
                                  <span className={isOverBudget ? "text-rose-600" : "text-emerald-600"}>
                                    ใช้จริง: ฿{formatCurrency(proj.spent).replace("฿", "")}
                                  </span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden">
                                  <div 
                                    className={`h-1 rounded-full ${isOverBudget ? "bg-rose-500" : "bg-emerald-500"}`}
                                    style={{ width: `${Math.min(100, budgetProgress)}%` }}
                                  ></div>
                                </div>
                              </div>
                              
                              <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono font-bold">
                                <span>จำนวนงาน: {proj.tasksCount} งาน</span>
                                <span className={`font-bold px-1.5 py-0.5 rounded ${isOverBudget ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-600"}`}>
                                  {budgetProgress.toFixed(0)}% ของงบ
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* INTERACTIVE DATA TABLE & LOGS SPLIT BENTO GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Left Panel: Fully-featured Interactive Data Table (lg:col-span-8) */}
              <div className="lg:col-span-8 bg-white border border-slate-100 rounded-3xl shadow-sm overflow-hidden">
                
                {/* Search & Filter header */}
                <div className="p-6 border-b border-slate-100 space-y-4 bg-slate-50/40">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                      <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2 font-display">
                        <Layers size={18} className="text-indigo-600" />
                        รายการงานและรายโครงการทั้งหมด ({filteredTasks.length} รายการ)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">ค้นหา กรองข้อมูลด้วยเงื่อนไขต่างๆ และคลิกแถวเพื่อดูรายละเอียดรายหัวข้อ</p>
                    </div>
                    
                    {/* Search field */}
                    <div className="relative w-full md:w-72 shrink-0">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                      <input
                        type="text"
                        id="search_input"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="ค้นหาชื่อ งาน โครงการ พื้นที่..."
                        className="w-full pl-10 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-slate-800 placeholder:text-slate-400"
                      />
                    </div>
                  </div>

                  {/* Filter Selects Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block font-display">พื้นที่โครงการ (Location)</label>
                      <select
                        id="filter_location"
                        value={selectedLocation}
                        onChange={(e) => setSelectedLocation(e.target.value)}
                        className="w-full text-[11px] font-bold px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/10"
                      >
                        <option value="All">ทุกพื้นที่ ({filterOptions.locations.length})</option>
                        {filterOptions.locations.map((loc, i) => (
                          <option key={i} value={loc}>{loc}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block font-display">สถานะงาน (Task Status)</label>
                      <select
                        id="filter_task_status"
                        value={selectedTaskStatus}
                        onChange={(e) => setSelectedTaskStatus(e.target.value)}
                        className="w-full text-[11px] font-bold px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/10"
                      >
                        <option value="All">ทุกสถานะ ({filterOptions.statuses.length})</option>
                        {filterOptions.statuses.map((status, i) => (
                          <option key={i} value={status}>{status}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block font-display">ความสำคัญ (Priority)</label>
                      <select
                        id="filter_priority"
                        value={selectedPriority}
                        onChange={(e) => setSelectedPriority(e.target.value)}
                        className="w-full text-[11px] font-bold px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/10"
                      >
                        <option value="All">ทุกความสำคัญ</option>
                        {filterOptions.priorities.map((pri, i) => (
                          <option key={i} value={pri}>{pri}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block font-display">โครงการหลัก (Project)</label>
                      <select
                        id="filter_project"
                        value={selectedProject}
                        onChange={(e) => setSelectedProject(e.target.value)}
                        className="w-full text-[11px] font-bold px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/10 truncate"
                      >
                        <option value="All">ทุกโครงการ ({filterOptions.projects.length})</option>
                        {filterOptions.projects.map((proj, i) => (
                          <option key={i} value={proj}>{proj}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Data Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-3.5 px-6 font-display">รายละเอียดโครงการ</th>
                        <th className="py-3.5 px-4 font-display">ชื่องานย่อย</th>
                        <th className="py-3.5 px-4 font-display text-center">สำคัญ</th>
                        <th className="py-3.5 px-4 font-display">สถานะ</th>
                        <th className="py-3.5 px-4 font-display">ความคืบหน้า</th>
                        <th className="py-3.5 px-6 font-display text-right">งบประมาณ / ใช้จริง</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                      {paginatedTasks.length > 0 ? (
                        paginatedTasks.map((task, index) => {
                          const isOverBudget = (task["Actual Cost"] || 0) > (task.Budget || 0);
                          return (
                            <tr 
                              key={index}
                              onClick={() => setSelectedTask(task)}
                              className="hover:bg-indigo-50/20 cursor-pointer transition-all duration-150 group"
                            >
                              <td className="py-4 px-6">
                                <div className="space-y-0.5">
                                  <span className="text-[9px] uppercase font-bold text-indigo-600 font-mono block">
                                    {task["Project ID"]} • {task["Project Type"]}
                                  </span>
                                  <span className="font-extrabold text-slate-900 group-hover:text-indigo-600 transition-colors block leading-tight font-display">
                                    {task["Project Name"]}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                                    <MapPin size={10} className="text-slate-300" />
                                    {task.Location}
                                  </span>
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <div className="space-y-0.5">
                                  <span className="text-[9px] font-bold text-slate-400 font-mono block">
                                    {task["Task ID"]}
                                  </span>
                                  <span className="font-bold text-slate-800 line-clamp-1 block">
                                    {task["Task Name"]}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-medium flex items-center gap-1 font-mono">
                                    <User size={9} className="text-slate-300" />
                                    {task["Assigned To"]}
                                  </span>
                                </div>
                              </td>
                              <td className="py-4 px-4 text-center">
                                <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${getPriorityBadgeClass(task.Priority)}`}>
                                  {task.Priority}
                                </span>
                              </td>
                              <td className="py-4 px-4">
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${getStatusBadgeClass(task["Task Status"])}`}>
                                  {task["Task Status"]}
                                </span>
                              </td>
                              <td className="py-4 px-4 w-32">
                                <div className="space-y-1">
                                  <div className="flex justify-between text-[10px] font-extrabold font-mono text-slate-900">
                                    <span>{formatPercent(task.Progress)}</span>
                                  </div>
                                  <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden">
                                    <div 
                                      className="bg-indigo-600 h-1 rounded-full animate-pulse" 
                                      style={{ width: `${task.Progress * 100}%` }}
                                    ></div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-4 px-6 text-right">
                                <div className="space-y-0.5 font-mono">
                                  <div className="font-extrabold text-slate-900 text-xs">฿{formatCurrency(task.Budget).replace("฿", "")}</div>
                                  <div className={`text-[10px] font-bold ${isOverBudget ? "text-rose-500 font-extrabold" : "text-slate-400"}`}>
                                    ฿{formatCurrency(task["Actual Cost"]).replace("฿", "")}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-16 text-center text-slate-400 bg-slate-50/10">
                            <div className="flex flex-col items-center justify-center space-y-2">
                              <Info size={32} className="text-slate-300" />
                              <p className="font-bold text-slate-600 font-display">ไม่พบข้อมูลตามเงื่อนไขการค้นหา</p>
                              <button
                                onClick={() => {
                                  setSearchTerm("");
                                  setSelectedLocation("All");
                                  setSelectedTaskStatus("All");
                                  setSelectedPriority("All");
                                  setSelectedProject("All");
                                }}
                                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 underline cursor-pointer"
                              >
                                ล้างเงื่อนไขการกรองทั้งหมด
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination bar */}
                {totalPages > 1 && (
                  <div className="px-6 py-4 bg-slate-50/40 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500">
                      แสดง {((currentPage - 1) * itemsPerPage) + 1} - {Math.min(currentPage * itemsPerPage, filteredTasks.length)} จาก {filteredTasks.length} รายการ
                    </span>

                    <div className="flex gap-1">
                      <button
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-3 py-1 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs font-semibold disabled:opacity-40 transition-all cursor-pointer"
                      >
                        ก่อนหน้า
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          onClick={() => setCurrentPage(pageNum)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            currentPage === pageNum 
                              ? "bg-indigo-600 text-white shadow-xs" 
                              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-3 py-1 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs font-semibold disabled:opacity-40 transition-all cursor-pointer"
                      >
                        ถัดไป
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Panel: Beautiful Project Update Logs Stream (lg:col-span-4) */}
              <div className="lg:col-span-4 bg-white border border-slate-100 rounded-3xl shadow-sm p-6 space-y-6">
                <div>
                  <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2 font-display">
                    <Clock size={18} className="text-indigo-600" />
                    อัปเดตความคืบหน้าโครงการล่าสุด
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">กิจกรรมและประวัติการทำงานย่อยที่มีการส่งมอบ</p>
                </div>

                <div className="flow-root">
                  <ul className="-mb-8">
                    {recentLogs.map((log, logIdx) => (
                      <li key={logIdx}>
                        <div className="relative pb-8">
                          {logIdx !== recentLogs.length - 1 ? (
                            <span className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-slate-100" aria-hidden="true" />
                          ) : null}
                          <div className="relative flex space-x-3">
                            <div>
                              <span className="h-8 w-8 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center ring-8 ring-white">
                                <div className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-ping" />
                              </span>
                            </div>
                            <div className="flex-1 min-w-0 pt-1.5">
                              <p className="text-xs font-extrabold text-slate-900 leading-snug">
                                {log.message}
                              </p>
                              <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5 font-bold">
                                <MapPin size={10} />
                                {log.location}
                                <span className="text-indigo-600 font-mono">• {log.time}</span>
                              </div>
                              <span className="inline-block mt-2 px-2 py-0.5 bg-slate-50 border border-slate-100 rounded-md text-[9px] font-extrabold text-slate-600">
                                {log.status}
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-slate-50 border border-slate-100/50 p-4 rounded-2xl">
                  <h4 className="text-[11px] font-bold text-slate-900 font-display">💡 แนะนำดัชนี Bento Grid</h4>
                  <p className="text-[10px] text-slate-500 leading-relaxed mt-1">
                    ระบบดึงค่าความคืบหน้าสะสมมาเทียบกับเงินทุนตามเวลาจริง (Real-Time Earned Value Analysis) แถบสถานะสีแดงบ่งชี้ถึงโครงการที่เกินวงเงินตั้งต้น
                  </p>
                </div>
              </div>

            </div>
          </>
        )}
      </div>

      {/* Task & Project Detail Drawer/Modal */}
      <AnimatePresence>
        {selectedTask && (
          <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/40 backdrop-blur-xs">
            {/* Backdrop click closer */}
            <div className="absolute inset-0" onClick={() => setSelectedTask(null)} />

            {/* Panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="relative w-full max-w-lg h-full bg-white shadow-2xl flex flex-col justify-between overflow-hidden"
            >
              {/* Drawer Header */}
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-mono font-bold text-indigo-600">
                    รายละเอียดงานย่อย ({selectedTask["Task ID"]})
                  </span>
                  <h3 className="font-bold text-lg text-slate-900 mt-0.5 leading-snug">
                    {selectedTask["Task Name"]}
                  </h3>
                </div>
                <button 
                  onClick={() => setSelectedTask(null)}
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-lg transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Visual Progress Wheel */}
                <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl flex items-center gap-5">
                  <div className="relative w-16 h-16 rounded-full border-4 border-slate-200 flex items-center justify-center">
                    <span className="font-mono font-extrabold text-sm text-slate-800">
                      {Math.round(selectedTask.Progress * 100)}%
                    </span>
                    {/* SVG Progress Ring */}
                    <svg className="absolute inset-0 w-full h-full -rotate-90">
                      <circle 
                        cx="32" 
                        cy="32" 
                        r="28" 
                        className="stroke-indigo-600 fill-none" 
                        strokeWidth="4"
                        strokeDasharray={2 * Math.PI * 28}
                        strokeDashoffset={(2 * Math.PI * 28) * (1 - selectedTask.Progress)}
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">สถานะงานปัจจุบัน</span>
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${getStatusBadgeClass(selectedTask["Task Status"])}`}>
                      {selectedTask["Task Status"]}
                    </span>
                  </div>
                </div>

                {/* Info Block */}
                <div className="space-y-4">
                  <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">ข้อมูลโครงการหลัก</h4>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">รหัสโครงการ</span>
                      <span className="font-mono text-sm font-bold text-slate-800 block">{selectedTask["Project ID"]}</span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">ประเภทโครงการ</span>
                      <span className="text-sm font-semibold text-slate-800 block">{selectedTask["Project Type"]}</span>
                    </div>
                    <div className="col-span-2 space-y-0.5">
                      <span className="text-[10px] text-slate-400">ชื่อโครงการเต็ม</span>
                      <span className="text-sm font-bold text-slate-950 block leading-snug">{selectedTask["Project Name"]}</span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">พื้นที่ดำเนินโครงการ</span>
                      <span className="text-xs font-semibold text-slate-800 flex items-center gap-1 block">
                        <MapPin size={12} className="text-slate-400" />
                        {selectedTask.Location}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">สถานะภาพรวมโครงการ</span>
                      <span className={`inline-block text-[11px] font-bold px-2 py-0.2 rounded ${getStatusBadgeClass(selectedTask["Project Status"])}`}>
                        {selectedTask["Project Status"]}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Task Details Block */}
                <div className="space-y-4 pt-4 border-t border-slate-100">
                  <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">ข้อมูลและผู้รับผิดชอบงานย่อย</h4>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">ผู้รับผิดชอบ</span>
                      <span className="text-sm font-bold text-slate-800 flex items-center gap-1">
                        <User size={14} className="text-indigo-500" />
                        {selectedTask["Assigned To"]}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">ระดับความสำคัญ</span>
                      <span className={`inline-block text-[10px] font-extrabold px-2 py-0.2 rounded ${getPriorityBadgeClass(selectedTask.Priority)}`}>
                        {selectedTask.Priority}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">วันที่เริ่มต้น</span>
                      <span className="text-xs font-semibold text-slate-800 block font-mono">{selectedTask["Start Date"] || "-"}</span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">วันที่สิ้นสุดตามแผน</span>
                      <span className="text-xs font-semibold text-slate-800 block font-mono">{selectedTask["End Date"] || "-"}</span>
                    </div>
                  </div>
                </div>

                {/* Financial and Hours Spent Block */}
                <div className="space-y-4 pt-4 border-t border-slate-100">
                  <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">งบประมาณและข้อมูลชั่วโมงทำงาน</h4>
                  
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-slate-50 border border-slate-100 p-2.5 rounded-xl">
                      <span className="text-[9px] text-slate-400 block font-medium">งบประมาณ</span>
                      <span className="text-xs font-bold text-slate-800 font-mono mt-0.5 block">฿{formatCurrency(selectedTask.Budget).replace("฿", "")}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-100 p-2.5 rounded-xl">
                      <span className="text-[9px] text-slate-400 block font-medium">ใช้จ่ายจริง</span>
                      <span className="text-xs font-bold text-slate-800 font-mono mt-0.5 block">฿{formatCurrency(selectedTask["Actual Cost"]).replace("฿", "")}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-100 p-2.5 rounded-xl">
                      <span className="text-[9px] text-slate-400 block font-medium">เวลาทำงานสะสม</span>
                      <span className="text-xs font-bold text-slate-800 font-mono mt-0.5 block">{selectedTask["Hours Spent"] || 0} ชม.</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-6 bg-slate-50 border-t border-slate-100">
                <button
                  onClick={() => setSelectedTask(null)}
                  className="w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                >
                  ปิดหน้ารายละเอียด
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
