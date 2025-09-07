-- Create uploads table
CREATE TABLE IF NOT EXISTS uploads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_token TEXT NOT NULL,
  original_path TEXT NOT NULL,
  result_path TEXT NOT NULL,
  params JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_uploads_user_token_created_at 
ON uploads(user_token, created_at);

-- Create RPC function to count uploads today
CREATE OR REPLACE FUNCTION count_uploads_today(p_uid TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN (
    SELECT COUNT(*)::INTEGER
    FROM uploads
    WHERE user_token = p_uid
    AND created_at >= CURRENT_DATE
    AND created_at < CURRENT_DATE + INTERVAL '1 day'
  );
END;
$$;

-- Create RPC function to list old uploads for cleanup
CREATE OR REPLACE FUNCTION list_old_uploads(p_days INTEGER)
RETURNS TABLE(
  id UUID,
  original_path TEXT,
  result_path TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT u.id, u.original_path, u.result_path
  FROM uploads u
  WHERE u.created_at < NOW() - (p_days || ' days')::INTERVAL;
END;
$$;

-- Grant execute permissions to service role (replace 'service_role' with your actual service role if different)
GRANT EXECUTE ON FUNCTION count_uploads_today(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION list_old_uploads(INTEGER) TO service_role;

-- Grant table permissions to service role
GRANT ALL ON uploads TO service_role;

-- Enable Row Level Security (optional, but recommended)
ALTER TABLE uploads ENABLE ROW LEVEL SECURITY;

-- Create policy to allow service role to access all rows
CREATE POLICY "Service role can access all uploads" ON uploads
FOR ALL USING (auth.role() = 'service_role');
