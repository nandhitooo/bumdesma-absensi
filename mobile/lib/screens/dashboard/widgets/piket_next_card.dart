import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';

import '../../../core/theme/app_theme.dart';
import '../../../models/piket_assignment.dart';
import '../../../widgets/section_card.dart';

/// Kartu "Piket Berikutnya" di Dashboard.
///
/// Menampilkan jadwal piket terdekat pegawai, termasuk yang dibuat otomatis
/// oleh fitur giliran (cycle) piket Sabtu — kalau barisnya berasal dari
/// giliran, kartu menandainya dengan badge "Giliran Otomatis".
class PiketNextCard extends StatelessWidget {
  final PiketAssignment assignment;

  const PiketNextCard({super.key, required this.assignment});

  @override
  Widget build(BuildContext context) {
    final tanggal = DateFormat(
      'EEEE, d MMMM yyyy',
      'id_ID',
    ).format(assignment.tanggal);

    return SectionCard(
      title: 'Piket Berikutnya',
      icon: Icons.event_available_rounded,
      trailing: assignment.fromRotation
          ? Container(
              padding: const EdgeInsets.symmetric(
                horizontal: 10,
                vertical: 4,
              ),
              decoration: BoxDecoration(
                color: AppColors.primarySoft,
                borderRadius: BorderRadius.circular(AppRadius.round),
                border: Border.all(color: AppColors.primary.withValues(alpha: 0.2)),
              ),
              child: Text(
                'Giliran Otomatis',
                style: AppTextStyles.caption.copyWith(
                  color: AppColors.primary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            )
          : null,
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: AppColors.primarySoft,
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
            child: const Icon(
              Icons.cleaning_services_rounded,
              color: AppColors.primary,
              size: 20,
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(tanggal, style: AppTextStyles.cardTitle),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  'Mohon hadir sesuai jadwal piket Sabtu.',
                  style: AppTextStyles.caption,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
