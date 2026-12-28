import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../services/media_helper.dart';
import '../theme/dzone_theme.dart';

class SupportScreen extends StatefulWidget {
  final AppStore store;

  const SupportScreen({super.key, required this.store});

  @override
  State<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends State<SupportScreen> {
  List<AssistedOrder> _assisted = [];
  bool _loading = true;
  bool _showAssisted = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      await widget.store.refreshSupportTickets();
      _assisted = await widget.store.api.fetchAssistedOrders(scope: 'mine').catchError((_) => <AssistedOrder>[]);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(content: Text(msg), behavior: SnackBarBehavior.floating, backgroundColor: DZoneTheme.ink),
      );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Customer Support Desk', style: TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.topBarDark,
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: DZoneTheme.crimson,
        foregroundColor: Colors.white,
        onPressed: _openNewTicketSheet,
        icon: const Icon(Icons.add_comment_outlined),
        label: const Text('New Ticket', style: TextStyle(fontWeight: FontWeight.w700)),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
            child: SegmentedButton<bool>(
              segments: [
                ButtonSegment(value: false, label: Text('Tickets (${s.supportTickets.length})')),
                ButtonSegment(value: true, label: Text('Assisted Orders (${_assisted.length})')),
              ],
              selected: {_showAssisted},
              onSelectionChanged: (v) => setState(() => _showAssisted = v.first),
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator(color: DZoneTheme.crimson))
                : RefreshIndicator(
                    color: DZoneTheme.crimson,
                    onRefresh: _load,
                    child: _showAssisted ? _buildAssistedList() : _buildTicketsList(s.supportTickets),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildTicketsList(List<SupportTicket> tickets) {
    if (tickets.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 110),
          Icon(Icons.support_agent_rounded, size: 54, color: DZoneTheme.muted),
          SizedBox(height: 10),
          Center(child: Text('No support tickets yet', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
          SizedBox(height: 4),
          Center(child: Text('Tap "New Ticket" for order help, refunds, or assisted ordering.', style: TextStyle(color: DZoneTheme.muted, fontSize: 12.5))),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 90),
      itemCount: tickets.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, idx) {
        final t = tickets[idx];
        return InkWell(
          onTap: () => _openTicketThread(t),
          borderRadius: BorderRadius.circular(14),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(t.ticketNumber, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                    _Badge(label: t.status.replaceAll('_', ' ').toUpperCase()),
                  ],
                ),
                const SizedBox(height: 6),
                Text(t.subject, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
                const SizedBox(height: 2),
                Text('${t.category} · ${t.priority.toUpperCase()} priority', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                const SizedBox(height: 6),
                Text(
                  t.description,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12.5, color: Color(0xFF47423C)),
                ),
                const SizedBox(height: 6),
                Text(
                  '${t.messages.length} message(s) · Tap to open chat',
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.crimson),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildAssistedList() {
    if (_assisted.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 110),
          Center(child: Text('No assisted orders yet.', style: TextStyle(color: DZoneTheme.muted))),
        ],
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: _assisted.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, idx) {
        final o = _assisted[idx];
        return Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: DZoneTheme.border),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(o.orderNumber, style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text('${o.paymentMethod} · ${o.trackingCode.isEmpty ? "Preparing" : o.trackingCode}', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                ],
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(formatINR(o.totalAmount), style: const TextStyle(fontWeight: FontWeight.w800)),
                  _Badge(label: o.status.toUpperCase()),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  void _openNewTicketSheet() {
    String category = kSupportCategories.first;
    String priority = 'medium';
    final subjCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final phoneCtrl = TextEditingController(text: widget.store.profile?.phone ?? '');
    PickedImagePayload? attachment;
    bool saving = false;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Raise Support Ticket', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: category,
                  decoration: const InputDecoration(labelText: 'Category'),
                  items: kSupportCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                  onChanged: (v) => setSheet(() => category = v ?? category),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: priority,
                  decoration: const InputDecoration(labelText: 'Priority'),
                  items: const [
                    DropdownMenuItem(value: 'low', child: Text('Low')),
                    DropdownMenuItem(value: 'medium', child: Text('Medium')),
                    DropdownMenuItem(value: 'high', child: Text('High')),
                    DropdownMenuItem(value: 'urgent', child: Text('Urgent')),
                  ],
                  onChanged: (v) => setSheet(() => priority = v ?? priority),
                ),
                const SizedBox(height: 8),
                TextField(controller: subjCtrl, decoration: const InputDecoration(labelText: 'Subject')),
                const SizedBox(height: 8),
                TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Callback Phone')),
                const SizedBox(height: 8),
                TextField(controller: descCtrl, maxLines: 3, decoration: const InputDecoration(labelText: 'Describe your issue or order list')),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: () async {
                    final img = await MediaHelper.pickImageDataUrl(ctx);
                    if (img != null) setSheet(() => attachment = img);
                  },
                  icon: const Icon(Icons.attach_file_rounded, size: 18),
                  label: Text(attachment == null ? 'Attach Photo / Slip (Optional)' : 'Attached: ${attachment!.fileName}'),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: DZoneTheme.crimson,
                    minimumSize: const Size.fromHeight(46),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: saving
                      ? null
                      : () async {
                          if (subjCtrl.text.trim().isEmpty || descCtrl.text.trim().isEmpty) {
                            _toast('Please enter subject and description.');
                            return;
                          }
                          setSheet(() => saving = true);
                          try {
                            await widget.store.api.createSupportTicket({
                              'category': category,
                              'priority': priority,
                              'subject': subjCtrl.text.trim(),
                              'description': descCtrl.text.trim(),
                              'customerPhone': phoneCtrl.text.trim(),
                              if (attachment != null)
                                'attachments': [
                                  {
                                    'fileName': attachment!.fileName,
                                    'mimeType': attachment!.mimeType,
                                    'dataUrl': attachment!.dataUrl,
                                  }
                                ],
                            });
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('Support ticket created!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Submitting...' : 'Submit Ticket'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openTicketThread(SupportTicket ticket) {
    final replyCtrl = TextEditingController();
    var current = ticket;
    bool sending = false;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: DZoneTheme.cream,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => SizedBox(
          height: MediaQuery.sizeOf(ctx).height * 0.78,
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.fromLTRB(16, 14, 8, 12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
                  border: Border(bottom: BorderSide(color: DZoneTheme.border)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(current.subject, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                          Text('${current.ticketNumber} · ${current.status.toUpperCase()}', style: const TextStyle(fontSize: 11, color: DZoneTheme.muted)),
                        ],
                      ),
                    ),
                    IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
                  ],
                ),
              ),
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.all(14),
                  children: [
                    Container(
                      padding: const EdgeInsets.all(12),
                      margin: const EdgeInsets.only(bottom: 10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF7ED),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFFED7AA)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(current.description, style: const TextStyle(fontSize: 13)),
                          if (current.attachments.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: current.attachments.map((att) => ActionChip(
                                    avatar: const Icon(Icons.attachment_rounded, size: 15),
                                    label: Text(att.fileName, style: const TextStyle(fontSize: 11)),
                                    onPressed: () async {
                                      try {
                                        final bytes = await widget.store.api.fetchBinaryBytes('/api/support/attachments/${Uri.encodeComponent(att.attachmentId)}');
                                        if (!ctx.mounted) return;
                                        showDialog<void>(
                                          context: ctx,
                                          builder: (dCtx) => Dialog(
                                            child: Column(
                                              mainAxisSize: MainAxisSize.min,
                                              children: [
                                                AppBar(
                                                  title: Text(att.fileName, style: const TextStyle(fontSize: 14)),
                                                  automaticallyImplyLeading: false,
                                                  actions: [IconButton(onPressed: () => Navigator.pop(dCtx), icon: const Icon(Icons.close))],
                                                ),
                                                Padding(
                                                  padding: const EdgeInsets.all(10),
                                                  child: Image.memory(bytes, fit: BoxFit.contain, errorBuilder: (_, __, ___) => const Text('Cannot preview this file format.')),
                                                ),
                                              ],
                                            ),
                                          ),
                                        );
                                      } catch (e) {
                                        _toast(e.toString());
                                      }
                                    },
                                  )).toList(),
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (current.status == 'resolved' || current.status == 'closed')
                      Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFECFDF5),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('Ticket Resolved', style: TextStyle(fontWeight: FontWeight.w800, color: DZoneTheme.emerald, fontSize: 12.5)),
                            if (current.resolutionSummary.isNotEmpty)
                              Text(current.resolutionSummary, style: const TextStyle(fontSize: 12)),
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 8,
                              children: [
                                OutlinedButton(
                                  onPressed: () async {
                                    try {
                                      final updated = await widget.store.api.updateSupportTicket(current.ticketId, {'customerReopen': true, 'reopenNote': 'Customer requested reopen from mobile app'});
                                      setSheet(() => current = updated);
                                      await _load();
                                      _toast('Ticket reopened.');
                                    } catch (e) {
                                      _toast(e.toString());
                                    }
                                  },
                                  child: const Text('Reopen Ticket', style: TextStyle(fontSize: 11.5)),
                                ),
                                if (current.customerRating == 0)
                                  FilledButton(
                                    style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                                    onPressed: () async {
                                      try {
                                        final updated = await widget.store.api.updateSupportTicket(current.ticketId, {'customerRating': 5, 'customerFeedback': 'Rated 5/5 from mobile app'});
                                        setSheet(() => current = updated);
                                        await _load();
                                        _toast('Thank you for rating support!');
                                      } catch (e) {
                                        _toast(e.toString());
                                      }
                                    },
                                    child: const Text('Rate 5★', style: TextStyle(fontSize: 11.5)),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ...current.messages.where((m) => !m.isInternal).map((m) {
                      final isMe = m.senderRole == 'customer';
                      return Align(
                        alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: isMe ? DZoneTheme.crimson : Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: isMe ? null : Border.all(color: DZoneTheme.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(m.senderName, style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: isMe ? Colors.white70 : DZoneTheme.muted)),
                              const SizedBox(height: 2),
                              Text(m.body, style: TextStyle(color: isMe ? Colors.white : DZoneTheme.ink, fontSize: 13)),
                            ],
                          ),
                        ),
                      );
                    }),
                  ],
                ),
              ),
              SafeArea(
                top: false,
                child: Container(
                  padding: EdgeInsets.fromLTRB(12, 8, 8, MediaQuery.viewInsetsOf(ctx).bottom + 10),
                  color: Colors.white,
                  child: Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: replyCtrl,
                          decoration: const InputDecoration(hintText: 'Write a reply...', isDense: true),
                        ),
                      ),
                      const SizedBox(width: 6),
                      IconButton.filled(
                        style: IconButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                        onPressed: sending
                            ? null
                            : () async {
                                if (replyCtrl.text.trim().isEmpty) return;
                                setSheet(() => sending = true);
                                try {
                                  final updated = await widget.store.api.postSupportMessage(current.ticketId, replyCtrl.text);
                                  replyCtrl.clear();
                                  setSheet(() => current = updated);
                                  await _load();
                                } catch (e) {
                                  _toast(e.toString());
                                } finally {
                                  if (ctx.mounted) setSheet(() => sending = false);
                                }
                              },
                        icon: const Icon(Icons.send_rounded, color: Colors.white, size: 18),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  final String label;
  const _Badge({required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(10)),
      child: Text(label, style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: DZoneTheme.sapphire)),
    );
  }
}
