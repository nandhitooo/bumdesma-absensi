import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';

import '../../../core/theme/app_theme.dart';
import '../../../models/attendance.dart';
import '../../../models/work_schedule.dart';
import '../../../widgets/section_card.dart';
import '../../../widgets/status_badge.dart';

class AttendanceSummaryCard extends StatelessWidget {
  final DailyAttendance? record;
  final bool loading;
  final WorkSchedule? schedule;

  const AttendanceSummaryCard({
    super.key,
    required this.record,
    required this.loading,
    this.schedule,
  });

  String _fmtTime(DateTime? t) =>
      t == null ? '--:--' : DateFormat('HH:mm').format(t);

  String get _statusHeader {
    if (record?.jamMasuk != null && record?.jamPulang != null) {
      return 'Absensi Hari Ini Lengkap';
    } else if (record?.jamMasuk != null) {
      return 'Sudah Absen Masuk';
    } else {
      return 'Belum Melakukan Absen';
    }
  }

  Color get _statusHeaderColor {
    if (record?.jamMasuk != null && record?.jamPulang != null) {
      return AppColors.success;
    } else if (record?.jamMasuk != null) {
      return AppColors.info;
    } else {
      return AppColors.warning;
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasMasuk = record?.jamMasuk != null;
    final hasPulang = record?.jamPulang != null;

    final jadwalMasukText = schedule != null
        ? 'Jadwal ${schedule!.jamMasukLabel} WIB'
        : 'Memuat jadwal...';
    final jadwalPulangText = schedule != null
        ? 'Jadwal ${schedule!.jamPulangLabel} WIB'
        : 'Memuat jadwal...';

    return SectionCard(
      title: 'Status Presensi Hari Ini',
      icon: Icons.calendar_today_rounded,
      trailing: loading
          ? const SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppColors.primary,
              ),
            )
          : Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: _statusHeaderColor.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(AppRadius.round),
                border: Border.all(
                  color: _statusHeaderColor.withValues(alpha: 0.3),
                  width: 1,
                ),
              ),
              child: Text(
                _statusHeader,
                style: AppTextStyles.caption.copyWith(
                  color: _statusHeaderColor,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
      child: Row(
        children: [
          Expanded(
            child: _AttendanceItemCard(
              title: 'Absen Masuk',
              time: _fmtTime(record?.jamMasuk),
              isActive: hasMasuk,
              icon: Icons.login_rounded,
              statusWidget: record?.statusMasuk != null
                  ? StatusBadge(status: record!.statusMasuk!, compact: true)
                  : _notCheckedIn(),
              detailText: record?.statusMasuk == AttendanceStatus.terlambat
                  ? 'Terlambat ${record?.terlambatMenit ?? ''}m'
                  : (hasMasuk ? 'Tepat Waktu' : jadwalMasukText),
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: _AttendanceItemCard(
              title: 'Absen Pulang',
              time: _fmtTime(record?.jamPulang),
              isActive: hasPulang,
              icon: Icons.logout_rounded,
              statusWidget: record?.statusPulang != null
                  ? StatusBadge(status: record!.statusPulang!, compact: true)
                  : _notCheckedIn(),
              detailText: record?.lemburMenit != null && record!.lemburMenit! > 0
                  ? 'Lembur ${record!.lemburMenit}m'
                  : (hasPulang ? 'Selesai Kerja' : jadwalPulangText),
            ),
          ),
        ],
      ),
    );
  }

  Widget _notCheckedIn() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.surfaceAlt,
        borderRadius: BorderRadius.circular(AppRadius.round),
        border: Border.all(color: AppColors.cardBorder, width: 1),
      ),
      child: Text(
        'Belum Absen',
        style: AppTextStyles.caption.copyWith(color: AppColors.textMuted),
      ),
    );
  }
}

class _AttendanceItemCard extends StatelessWidget {
  final String title;
  final String time;
  final bool isActive;
  final IconData icon;
  final Widget statusWidget;
  final String detailText;

  const _AttendanceItemCard({
    required this.title,
    required this.time,
    required this.isActive,
    required this.icon,
    required this.statusWidget,
    required this.detailText,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.cardBorder, width: 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: isActive
                      ? AppColors.primarySoft
                      : AppColors.surfaceAlt,
                  borderRadius: BorderRadius.circular(AppRadius.sm),
                ),
                child: Icon(
                  icon,
                  color: isActive ? AppColors.primary : AppColors.textMuted,
                  size: 16,
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(title, style: AppTextStyles.caption),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            time,
            style: AppTextStyles.screenTitle.copyWith(
              color: isActive ? AppColors.textPrimary : AppColors.textMuted,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          statusWidget,
          const SizedBox(height: AppSpacing.xs),
          Text(
            detailText,
            style: AppTextStyles.caption.copyWith(
              color: isActive ? AppColors.textSecondary : AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }
}
