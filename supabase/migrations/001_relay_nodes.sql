-- Sovereign Messenger: Relay Node Registry
-- This table ONLY stores relay node information
-- NO user data, messages, or personal information is ever stored

-- Create relay_nodes table
CREATE TABLE relay_nodes (
  node_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address INET NOT NULL,
  port INTEGER NOT NULL CHECK (port > 0 AND port < 65536),
  public_key TEXT NOT NULL UNIQUE,
  region TEXT, -- e.g., 'us-east', 'eu-west'
  uptime_score FLOAT DEFAULT 1.0 CHECK (uptime_score >= 0 AND uptime_score <= 1),
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Create indices for performance
CREATE INDEX idx_relay_nodes_last_seen ON relay_nodes(last_seen DESC);
CREATE INDEX idx_relay_nodes_region ON relay_nodes(region);
CREATE INDEX idx_relay_nodes_uptime ON relay_nodes(uptime_score DESC);

-- Create view for active relays (seen in last hour)
CREATE VIEW active_relays AS
SELECT 
  node_id,
  ip_address,
  port,
  public_key,
  region,
  uptime_score,
  last_seen
FROM relay_nodes
WHERE last_seen > NOW() - INTERVAL '1 hour'
ORDER BY uptime_score DESC, last_seen DESC;

-- Function to update relay heartbeat
CREATE OR REPLACE FUNCTION update_relay_heartbeat(
  p_node_id UUID,
  p_uptime_score FLOAT DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  UPDATE relay_nodes
  SET 
    last_seen = NOW(),
    uptime_score = COALESCE(p_uptime_score, uptime_score)
  WHERE node_id = p_node_id;
END;
$$ LANGUAGE plpgsql;

-- Function to clean up stale relays (not seen in 24 hours)
CREATE OR REPLACE FUNCTION cleanup_stale_relays()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM relay_nodes
  WHERE last_seen < NOW() - INTERVAL '24 hours'
  RETURNING COUNT(*) INTO deleted_count;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create scheduled job to clean stale relays (runs every 6 hours)
-- Note: Requires pg_cron extension
SELECT cron.schedule(
  'cleanup-stale-relays',
  '0 */6 * * *', -- Every 6 hours
  $$SELECT cleanup_stale_relays();$$
);

-- Row Level Security Policies
ALTER TABLE relay_nodes ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read relay nodes (public information)
CREATE POLICY "Relay nodes are publicly readable"
ON relay_nodes FOR SELECT
TO anon, authenticated
USING (true);

-- Only service role can insert/update/delete
CREATE POLICY "Only service role can modify relay nodes"
ON relay_nodes FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Grant permissions
GRANT SELECT ON relay_nodes TO anon, authenticated;
GRANT SELECT ON active_relays TO anon, authenticated;
GRANT ALL ON relay_nodes TO service_role;

-- Insert bootstrap relay nodes (replace with your actual relay IPs)
INSERT INTO relay_nodes (ip_address, port, public_key, region) VALUES
  ('127.0.0.1', 3001, 'relay1_public_key_placeholder', 'localhost'),
  ('127.0.0.1', 3002, 'relay2_public_key_placeholder', 'localhost')
ON CONFLICT (public_key) DO NOTHING;

-- Create comments for documentation
COMMENT ON TABLE relay_nodes IS 'Registry of volunteer relay nodes for message forwarding';
COMMENT ON COLUMN relay_nodes.uptime_score IS 'Score from 0-1 based on relay reliability';
COMMENT ON VIEW active_relays IS 'Relays that have been seen in the last hour';