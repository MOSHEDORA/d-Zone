import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../theme/dzone_theme.dart';

/// Native mobile equivalent of the web app's PartnerApprovalGate.
/// Blocks Seller Studio / Service Pro Studio until Admin approves KYC (`status == 'verified'`).
class PartnerApprovalGate extends StatefulWidget {
  final String vendorRole; // 'seller' | 'service_supplier'
  final bool hasProfile;
  final String businessName;
  final String subtitle;
  final VendorKycRecord? kycRecord;
  final Future<void> Function() onRefresh;
  final VoidCallback onEditProfile;
  final VoidCallback onUploadKyc;

  const PartnerApprovalGate({
    super.key,
    required this.vendorRole,
    required this.hasProfile,
    required this.businessName,
    this.subtitle = '',
    required this.kycRecord,
    required this.onRefresh,
    required this.onEditProfile,
    required this.onUploadKyc,
  });

  @override
  State<PartnerApprovalGate> createState() => _PartnerApprovalGateState();
}

class _PartnerApprovalGateState extends State<PartnerApprovalGate> {
  bool _checking = false;

  Future<void> _handleRefresh() async {
    if (_checking) return;
    setState(() => _checking = true);
    try {
      await widget.onRefresh();
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isSeller = widget.vendorRole == 'seller';
    final roleLabel = isSeller ? 'Seller Store' : 'Service Partner';
    final hubLabel = isSeller ? 'Seller Studio' : 'Service Pro Studio';
    final kyc = widget.kycRecord;
    final isPending = kyc?.isPending == true;
    final isRejected = kyc?.isRejected == true;
    final isVerified = kyc?.isVerified == true;

    final Color bannerBg;
    final Color accent;
    final IconData icon;
    final String eyebrow;
    final String title;
    final String description;

    if (!widget.hasProfile) {
      bannerBg = const Color(0xFFF8FAFC);
      accent = DZoneTheme.sapphire;
      icon = isSeller ? Icons.storefront_outlined : Icons.handyman_outlined;
      eyebrow = 'STEP 1 OF 3 · PROFILE REQUIRED';
      title = isSeller ? 'Set up your Seller Store' : 'Set up your Service Profile';
      description = isSeller
          ? 'Enter your store name, shop city, PIN code, and categories first. Then upload Government Proof (KYC) for Admin approval.'
          : 'Enter your business name, service categories, city, and radius first. Then upload Government Proof (KYC) for Admin approval.';
    } else if (isPending) {
      bannerBg = const Color(0xFFFFFBEB);
      accent = const Color(0xFFB45309);
      icon = Icons.hourglass_top_rounded;
      eyebrow = 'WAITING FOR ADMIN APPROVAL';
      title = 'Access is waiting for Admin approval';
      description =
          'Your $roleLabel details and Government Proof have been sent to the D-Zone Admin Team. Until an Admin approves your KYC, $hubLabel remains locked. This screen auto-checks status every 15 seconds.';
    } else if (isRejected) {
      bannerBg = const Color(0xFFFFF1F2);
      accent = DZoneTheme.crimson;
      icon = Icons.gpp_bad_outlined;
      eyebrow = 'APPROVAL REJECTED · RESUBMISSION NEEDED';
      title = 'Your approval request needs an update';
      description =
          'The Admin team could not approve your previous $roleLabel request. Please review the note below and upload a clearer or updated Government Proof to resubmit.';
    } else {
      bannerBg = const Color(0xFFFAF9F7);
      accent = DZoneTheme.crimson;
      icon = Icons.lock_outline_rounded;
      eyebrow = '$roleLabel Verification Required';
      title = 'Submit Government Proof to unlock $hubLabel';
      description = isSeller
          ? 'Without Admin KYC approval, sellers cannot list or sell products. Upload your Aadhaar, PAN, GST/Udyam, or Passport below to send your request to Admin.'
          : 'Without Admin KYC approval, service partners cannot go online, publish services, or accept jobs. Upload your Government ID below to send your request to Admin.';
    }

    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _handleRefresh,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: DZoneTheme.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Top Accent Banner
                Container(
                  color: bannerBg,
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: accent.withValues(alpha: 0.35)),
                        ),
                        child: Icon(icon, color: accent, size: 24),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              eyebrow.toUpperCase(),
                              style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: accent, letterSpacing: 0.6),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              title,
                              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: DZoneTheme.ink, height: 1.2),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        description,
                        style: const TextStyle(fontSize: 13, color: Color(0xFF4A453F), height: 1.4),
                      ),
                      if (isRejected && (kyc?.reviewNote.isNotEmpty ?? false)) ...[
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFF1F2),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: DZoneTheme.crimson.withValues(alpha: 0.35)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'ADMIN REJECTION NOTE',
                                style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: DZoneTheme.crimson),
                              ),
                              const SizedBox(height: 3),
                              Text(kyc!.reviewNote, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),

                      // 3-Step Approval Progress
                      _StepTile(
                        stepNumber: 1,
                        title: isSeller ? 'Store Profile Details' : 'Service Profile Details',
                        subtitle: widget.hasProfile
                            ? '${widget.businessName}${widget.subtitle.isNotEmpty ? " · ${widget.subtitle}" : ""}'
                            : 'Not set up yet',
                        done: widget.hasProfile,
                        active: !widget.hasProfile,
                      ),
                      const SizedBox(height: 8),
                      _StepTile(
                        stepNumber: 2,
                        title: 'Government Proof (KYC) Submitted',
                        subtitle: kyc == null
                            ? 'Upload Aadhaar, PAN, GST/Udyam, or Passport'
                            : '${kyc.proofType} (${kyc.proofNumberMasked}) · ${kyc.documentFileName}',
                        done: kyc != null && !isRejected,
                        active: widget.hasProfile && (kyc == null || isRejected),
                        isError: isRejected,
                      ),
                      const SizedBox(height: 8),
                      _StepTile(
                        stepNumber: 3,
                        title: 'Admin Approval & Unlock',
                        subtitle: isVerified
                            ? 'Verified — full access unlocked'
                            : isPending
                                ? 'Waiting in Admin → Partner Approvals (KYC)'
                                : isRejected
                                    ? 'Resubmit updated ID proof for review'
                                    : 'Locked until Admin approves your KYC',
                        done: isVerified,
                        active: isPending,
                        isPending: isPending,
                      ),

                      const SizedBox(height: 18),

                      // Primary Action Button
                      if (!widget.hasProfile)
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: DZoneTheme.crimson,
                            minimumSize: const Size.fromHeight(48),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          onPressed: widget.onEditProfile,
                          icon: Icon(isSeller ? Icons.storefront_outlined : Icons.handyman_outlined, size: 18),
                          label: Text(isSeller ? 'Step 1: Set Up Store Details' : 'Step 1: Set Up Service Profile'),
                        )
                      else if (kyc == null || isRejected)
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: DZoneTheme.crimson,
                            minimumSize: const Size.fromHeight(48),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          onPressed: widget.onUploadKyc,
                          icon: const Icon(Icons.upload_file_rounded, size: 18),
                          label: Text(isRejected ? 'Re-upload Government Proof (KYC)' : 'Step 2: Upload Government Proof (KYC)'),
                        )
                      else
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: const Color(0xFFB45309),
                            minimumSize: const Size.fromHeight(48),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          onPressed: _checking ? null : _handleRefresh,
                          icon: _checking
                              ? const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                                )
                              : const Icon(Icons.refresh_rounded, size: 18),
                          label: Text(_checking ? 'Checking Approval Status...' : 'Check Approval Status'),
                        ),

                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        alignment: WrapAlignment.center,
                        children: [
                          if (widget.hasProfile)
                            OutlinedButton.icon(
                              onPressed: widget.onEditProfile,
                              icon: const Icon(Icons.edit_outlined, size: 16),
                              label: Text(isSeller ? 'Edit Store Details' : 'Edit Profile'),
                            ),
                          if (widget.hasProfile && isPending)
                            OutlinedButton.icon(
                              onPressed: widget.onUploadKyc,
                              icon: const Icon(Icons.upload_file_outlined, size: 16),
                              label: const Text('Update KYC Document'),
                            ),
                          if (widget.hasProfile && (kyc == null || isRejected))
                            OutlinedButton.icon(
                              onPressed: _checking ? null : _handleRefresh,
                              icon: const Icon(Icons.refresh_rounded, size: 16),
                              label: Text(_checking ? 'Checking...' : 'Check Status'),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _StepTile extends StatelessWidget {
  final int stepNumber;
  final String title;
  final String subtitle;
  final bool done;
  final bool active;
  final bool isError;
  final bool isPending;

  const _StepTile({
    required this.stepNumber,
    required this.title,
    required this.subtitle,
    this.done = false,
    this.active = false,
    this.isError = false,
    this.isPending = false,
  });

  @override
  Widget build(BuildContext context) {
    final bg = done
        ? const Color(0xFFECFDF5)
        : isError
            ? const Color(0xFFFFF1F2)
            : isPending
                ? const Color(0xFFFFFBEB)
                : active
                    ? const Color(0xFFEFF6FF)
                    : const Color(0xFFFAF9F7);
    final border = done
        ? DZoneTheme.emerald.withValues(alpha: 0.35)
        : isError
            ? DZoneTheme.crimson.withValues(alpha: 0.4)
            : isPending
                ? const Color(0xFFF59E0B).withValues(alpha: 0.45)
                : active
                    ? DZoneTheme.sapphire.withValues(alpha: 0.35)
                    : DZoneTheme.border;
    final fg = done
        ? DZoneTheme.emerald
        : isError
            ? DZoneTheme.crimson
            : isPending
                ? const Color(0xFFB45309)
                : active
                    ? DZoneTheme.sapphire
                    : DZoneTheme.muted;

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Row(
        children: [
          Container(
            width: 26,
            height: 26,
            decoration: BoxDecoration(color: fg.withValues(alpha: 0.14), shape: BoxShape.circle),
            alignment: Alignment.center,
            child: done
                ? Icon(Icons.check_rounded, size: 16, color: fg)
                : Text('$stepNumber', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: fg)),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: done || isError || isPending || active ? DZoneTheme.ink : DZoneTheme.muted)),
                const SizedBox(height: 1),
                Text(subtitle, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
